// The axe is in his hand, over his shoulder or on the ground beside him, the funnel on his head, in the air or upside down, and the rust
// and the glow of his heart are letters drawn as others: all of that stays as it is when a move is cut short, unless the move sees to it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeStage, loadAbilities, ability, props, hooks, env, spotPoint, FLOOR } from './lib/pretend-stage.mjs';
import { BoundsCanvas } from './lib/bounds-canvas.mjs';
import { live } from './lib/live.mjs';

const read = id => JSON.parse(readFileSync(new URL(`../companions/${id}/design.json`, import.meta.url), 'utf8'));
const man = read('tin-man'), spider = read('spider'), whale = read('docker');
await loadAbilities([man, spider, whale]);
const { sleep } = await import('../engine/acts.js');
const { travelTo, baseOf } = await import('../engine/travel.js');
const { spawnPest, pestAppears } = await import('../engine/pestkinds.js');
const { mended } = await import('../engine/abilities/silkheart.js');
const { lookFor } = await import('../engine/skins.js');
const { OUTFITS } = await import('../engine/outfits.js');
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
    for (const [id, { colors = {} }] of [['plain', {}], ...Object.entries(skins)]) {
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

// ---------- what goes on around him in the middle of a move ----------
const thing = kind => [...props].find(o => o.kind === kind);
// Everything a thing draws now: its squares as [x, y, w, h] on screen, in the order they are drawn, and the box around them.
function drawing(o, now) {
  const before = env.ctx, squares = [];
  env.ctx = new Proxy({}, { get: (_, key) => (key === 'getTransform' ? undefined : (...at) => { if (key === 'fillRect') squares.push(at); }), set: () => true });
  try { o.draw?.(now); o.drawFront?.(now); } finally { env.ctx = before; }
  const of = (fn, k, size) => fn(...squares.map(q => q[k] + (size ? q[k + 2] : 0)));
  return { squares, box: squares.length ? { l: of(Math.min, 0), t: of(Math.min, 1), r: of(Math.max, 0, true), b: of(Math.max, 1, true) } : null };
}
// (Turned, it is drawn on another canvas first: then only the box around it is known.)
function boxOf(o, now) {
  const before = env.ctx, canvas = new BoundsCanvas();
  try { env.ctx = canvas.getContext('2d'); o.draw?.(now); o.drawFront?.(now); const [l, t, r, b] = env.ctx.bounds; return l < r ? { l, t, r, b } : null; } finally { env.ctx = before; }
}
const SOURCE = { id: 'src', kind: 'edge', x1: 150, x2: 550, y: 450 };
const treeFrom = async (x, source = SOURCE) => {
  const world = await live(['tin-man'], { size: 3, surfaces: [source] }), me = world.me('tin-man');
  world.place('tin-man', 'src', x);
  world.runtime.commands.run(me, g => travelTo({ ledge: FLOOR, dx: 780, rest: 'stand' }, g, 'kindtree'));
  await world.until(() => thing('tree'));
  return { world, me };
};
// Until he stands somewhere, whole.
async function comesDown({ world, me }, when) {
  await world.until(() => me.idle, 20000);
  await world.play(200);
  const at = me.anchor && spotPoint(me, me.anchor);
  assert.ok(at && Math.hypot(at.x - me.x, at.y - me.y) < 1, `${when}: he stands somewhere`);
  assert.deepEqual([me.rot, me.jump, me.alpha, me.moving, [...props].map(o => o.kind)], [0, 0, 1, false, []], when);
  assert.deepEqual(world.errors, [], when);
}

test('the tree goes when the window it stands on is closed, and he comes down', async () => {
  const phases = {
    'while it grows': () => false,
    'while it carries him': () => thing('tree')?.holds,
    'halfway there': me => thing('tree')?.holds && me.x > 560,
    'after he is down': me => thing('tree')?.crown && !thing('tree').holds && !me.along && me.x > 600,
  };
  for (const [when, now] of Object.entries(phases)) {
    const it = await treeFrom(350), { world, me } = it;
    try {
      if (when === 'while it grows') await world.play(500); else await world.until(() => now(me));
      world.screen.surfaces.length = 0;
      await world.play(260);
      assert.equal(thing('tree'), undefined, `closed ${when}: a quarter of a second later nothing of it is left`);
      await comesDown(it, `closed ${when}`);
      assert.equal(baseOf(me.anchor), FLOOR);
    } finally { await world.close(); }
  }
});

test('the tree stands on its window, and is no wider than that, wherever its edges go meanwhile', async () => {
  // (Which edge comes in, how far, and when: while it grows, while he looks at it, while it carries him, after he is down.)
  const cases = [['x1', 255, 450], ['x1', 230, 200], ['x2', 310, 300], ['x2', 325, 1500], ['x1', 250, 1500], ['x2', 300, 3200], ['x1', 340, 3200], ['x2', 305, 4600], ['x1', 345, 4600]];
  for (const [edge, to, ms] of cases) {
    const it = await treeFrom(280, { ...SOURCE, x2: 400, y: 510 }), { world, me } = it, q = world.screen.surfaces[0], when = `${edge} to ${to} after ${ms} ms`, { now } = world;
    try {
      let seen = 0;
      while (!me.idle) {
        if (world.now - now >= ms && q[edge] !== to) { q[edge] = to; await world.play(32); }       // (two frames until it knows)
        await world.play(16);
        const tree = thing('tree');
        if (!tree || tree.grown < 0.05) continue;
        const { squares: [[x, y, w, h]], box } = drawing(tree, world.now);
        seen++;
        assert.ok(x + w / 2 >= q.x1 && x + w / 2 <= q.x2 && Math.abs(y + h - q.y) <= 6, `${when}, ${world.now - now} ms: its foot is at ${x}, ${y}, the window from ${q.x1} to ${q.x2} at ${q.y}`);
        // (As long as all of it is over the window: once it leaves with him its crown is wherever it takes him.)
        if (me.y === q.y && me.x < 400) assert.ok(box.l >= q.x1 - 2 && box.r <= q.x2 + 2, `${when}, ${world.now - now} ms: it goes from ${box.l} to ${box.r}, the window from ${q.x1} to ${q.x2}`);
      }
      assert.ok(seen > 200, when);
      await comesDown(it, when);
    } finally { await world.close(); }
  }
});

// One throw of the funnel in a duel. after(stage, other): what happens once it is in the air.
async function thrown({ sizes: [mine, its] = [3, 3], other = whale, fate = 'hit', after = () => {} } = {}) {
  const { attackOnce } = await import('../engine/fights.js');
  const stage = makeStage({ s: 3, w: 460, h: 180, fps: 60, seed: 'duel' }), me = stage.add(man, 'floor', 80), foe = stage.add(other, 'floor', 230), said = { blow: null, low: -Infinity };
  Object.assign(me, { s: mine, size: mine - 3 }); Object.assign(foe, { s: its, size: its - 3 });
  try {
    let hits, flew = false;
    hooks.playWith(me, [foe], async ([g, gF]) => {
      hits = await attackOnce(g, gF, { move: 'funnelcatch', fate, way: fate === 'out' ? 'back' : null, began({ S }) {
        const alive = Object.getOwnPropertyDescriptor(S, 'alive');
        Object.defineProperty(S, 'alive', { ...alive, set(v) {
          const o = thing('funnel');
          if (!v) said.blow = { funnel: o && boxOf(o, stage.now()), foe: { ...foe.bbox } };
          alive.set.call(S, v);
        } });
      } });
    });
    await stage.play(12000, () => {
      const o = thing('funnel'), box = o && boxOf(o, stage.now());
      if (!flew && box && Math.abs(o.angle) > 0.1) { flew = true; after(stage, foe, me); }
      if (flew && box) said.low = Math.max(said.low, box.b);
      return hits !== undefined || stage.errors.length > 0;
    });
    assert.deepEqual(stage.errors, []);
    assert.equal(thing('funnel'), undefined);
    return { hits, ...said, ground: stage.ledge('floor').geom().y };
  } finally { stage.done(); }
}
const meet = (a, b) => !!a && !!b && a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b;
const goesAside = by => (stage, foe) => stage.stand(foe, { ledge: FLOOR, dx: foe.anchor.dx + by, rest: 'stand' });

test('the funnel hits in a duel where it comes down over the other one, and else falls on the ground', async () => {
  for (const sizes of [[3, 3], [2, 8], [8, 2]]) assert.equal((await thrown({ sizes })).hits, 1, `who stands there is hit, ${sizes}`);
  const gone = await thrown({ after: goesAside(130) });
  assert.equal(gone.hits, 0, 'who has gone 130 pixels away is not');
  assert.ok(gone.low > gone.ground - 8, `it falls on the ground: down to ${gone.low}, which is at ${gone.ground}`);
  assert.equal((await thrown({ fate: 'out' })).hits, 0, 'nor who jumps back');
  // However far somebody has gone meanwhile, and however large: it only hits whom it touches.
  for (const sizes of [[3, 3], [2, 7], [6, 2]]) for (const by of [-400, -200, -90, -45, -24, -9, 9, 24, 45, 90, 200]) {
    const { hits, blow } = await thrown({ sizes, other: spider, after: goesAside(by) });
    if (hits) assert.ok(meet(blow.funnel, blow.foe), `${by} pixels aside, ${sizes}: ${JSON.stringify(blow)}`);
    else assert.ok(Math.abs(by) >= 24, `${by} pixels aside, ${sizes}: that near it is still hit`);
  }
});

test('the funnel hits nobody once he has another hat on and it is gone', async () => {
  const { hits } = await thrown({ after: (stage, foe, me) => { me.outfit = { ...me.outfit, head: 'tophat' }; } });
  assert.equal(hits, 0);
  // (Against a pest he throws the one he has behind his back.)
  const stage = makeStage({ s: 3, w: 300, h: 110, seed: 'tin' }), me = stage.add(man, 'floor', 60);
  try {
    let changed = false, pest = null, seen = false;
    stage.run(me, async g => { pest = spawnPest(g, me.anchor, 'bug'); await pestAppears(g, pest); await ability('funnelcatch').attack(g, pest); });
    await stage.play(40000, () => {
      const o = thing('funnel');
      if (!changed && o && Math.abs(o.angle) > 0.1) { changed = true; me.outfit = { ...me.outfit, head: 'tophat' }; }
      if (changed && pest.alive && pest.alpha === 0) seen ||= !!boxOf(o, stage.now());
      return !me.busy;
    });
    assert.deepEqual([changed, pest.alive, seen, stage.errors], [true, false, true, []]);
    asEver(me, 'at the end');
  } finally { stage.done(); }
});

test('what somebody paints on him while the oil runs down shows in the next picture', async () => {
  const own = structuredClone(man), column = 4, row = 8, key = 'front.bare', { art } = own.body.variants.bare;
  own.skins.mine = { label: 'Mine', ink: { colors: { a: '#fa17c3' }, plain: {}, drawings: { [key]: art.map((line, r) => [...line].map((_, c) => (r === row && c === column ? 'a' : '.')).join('')) } } };
  const stage = makeStage({ s: 3, fps: 60, w: 240, h: 140 }), me = stage.add(own, 'floor', 90), missing = [];
  try {
    let painted = null;
    const runs = () => { const p = me.pose.patch?.(); return p?.rows[row - p.row]?.[column] !== undefined; };
    stage.run(me, g => ability('oilshimself').idle(g));
    await stage.play(20000, () => {
      if (painted !== null && me.pose.variant === 'bare' && !me.rig.px.some(q => q[3] === 'a')) missing.push(Math.round(stage.now() - painted));
      if (painted === null && runs()) { painted = stage.now(); me.look = lookFor(own, 'mine'); }
      return !me.busy;
    });
    assert.ok(painted !== null);
    assert.deepEqual(missing, [], 'pictures without it, so many ms after it was painted');
    assert.deepEqual(stage.errors, []);
  } finally { stage.done(); }
});

test('the ladybird sits on whatever hat he has on by then, or flies off', async () => {
  const hats = Object.keys(OUTFITS.head);
  for (const from of hats) for (const to of hats) for (const ms of from === to ? [0] : [0, 300]) {
    const stage = makeStage({ s: 3, w: 240, h: 140 }), me = stage.add(man, 'floor', 90), when = `${from}, then ${to} after ${ms} ms`;
    me.outfit = { ...me.outfit, head: from };
    try {
      let sat = null, changed = null, off = 0;
      stage.run(me, g => ability('ladybird').idle(g));
      await stage.play(20000, () => {
        const it = thing('ladybird'), sits = it?.how === 'climbs' && it.still && it.y < -12;
        if (sits && sat === null) sat = stage.now();
        if (sat === null) return !me.busy;
        if (sits && changed !== stage.now()) {
          // (As on the tip of his funnel: it reaches one square above the highest one under it.)
          const box = boxOf(it, stage.now()), top = me.y + Math.min(...me.rig.px.filter(q => q[0] >= -1 && q[0] <= 1).map(q => q[1])) * me.s;
          if (Math.abs(top - me.s - box.t) > 1) off++;
        }
        if (changed === null && stage.now() - sat >= ms) { changed = stage.now(); me.outfit = { ...me.outfit, head: to }; }
        return !it || it.how === 'flies';
      });
      assert.ok(sat !== null && changed !== null, when);
      assert.equal(off, 0, `${when}: pictures in which it sits in the air, or in the hat`);
      assert.deepEqual(stage.errors, []);
    } finally { stage.done(); }
  }
});

test('a drop of oil ends where its glint is, also when the window moves while it falls', async () => {
  const { canProp, drip, OIL } = await import('../engine/abilities/tinparts.js');
  for (const [by, up] of [[0, 0], [73, 16], [-30, -12], [12, 30]]) {
    // (A canvas that keeps the squares in the color of the oil, and where the stars are.)
    const stage = makeStage({ s: 3, w: 400, h: 140, windows: [{ id: 'w', x1: 40, x2: 150, rise: 35 }] }), me = stage.add(man, 'w', 80), { ctx } = env, { fillRect } = ctx;
    let drop = null, now = [], glint = null, last = null, moved = false;
    ctx.constructor.prototype.fillRect = function (x, y, w, h) { if (this === ctx && this.fillStyle === OIL[0] && w <= 2 * me.s) now.push({ x: x + w / 2, y: y + h / 2 }); return fillRect.call(this, x, y, w, h); };
    try {
      const target = () => ({ x: me.x + 4 * me.s, y: me.y - 4 * me.s });
      stage.run(me, async g => {
        const can = canProp(me);
        Object.assign(can, { x: 1, y: -13, hidden: true });
        await drip(g, can, target);
        glint = target();
      });
      await stage.play(3000, () => {
        if (now.length && glint === null) { drop = now.at(-1); last = target(); if (!moved) { moved = true; const w = stage.wins[0]; w.x1 += by; w.x2 += by; w.rise += up; } }
        now = [];
        return !me.busy;
      });
      assert.ok(drop && glint, 'there is a drop');
      assert.ok(Math.hypot(drop.x - glint.x, drop.y - glint.y) <= 5 * me.s, `moved by ${by}, ${up}: the drop was last at ${Math.round(drop.x)}, ${Math.round(drop.y)}, its glint is at ${Math.round(glint.x)}, ${Math.round(glint.y)} (it was to be at ${JSON.stringify(last)})`);
      assert.deepEqual(stage.errors, []);
    } finally { ctx.constructor.prototype.fillRect = fillRect; stage.done(); }
  }
});

test('he and the friend who sews let go of each other as soon as there is no room for the two', async () => {
  const changes = {
    'the friend is put right beside him': ({ world, me }) => world.place('spider', 'src', me.x + 5),
    'the friend is put on the other side of him, as near': ({ world, me }) => world.place('spider', 'src', me.x - 12),
    'the friend has grown': ({ friend }) => Object.assign(friend, { size: 5, s: 8 }),
    'he has grown': ({ me }) => Object.assign(me, { size: 5, s: 8 }),
  };
  const moments = { 'with the heart out': () => thing('silkheart'), 'with the needle out': friend => thing('silkheart')?.needle && friend.bob };
  for (const [what, change] of Object.entries(changes)) for (const [when, now] of Object.entries(moments)) {
    const world = await live(['tin-man', 'spider'], { size: 3, surfaces: [{ id: 'src', kind: 'edge', x1: 150, x2: 650, y: 500 }] });
    try {
      const me = world.me('tin-man'), friend = world.me('spider');
      world.place('tin-man', 'src', 350); world.place('spider', 'src', 560);
      await world.play(400);
      world.runtime.commands.run(me, async g => { assert.ok(hooks.playWith(me, [friend], mended)); });
      await world.until(() => now(friend), 12000);
      change({ world, me, friend });
      await world.play(240);
      assert.deepEqual([[...props].map(o => o.kind), me.idle, friend.idle, friend.bob, friend.pose.eyes, me.pose.swap || null], [[], true, true, 0, 'center', null], `${what}, ${when}`);
      assert.deepEqual(world.errors, []);
    } finally { await world.close(); }
  }
});

test('however many can start the sewing by themselves, it waits as long after the last one', async () => {
  const { pace } = await import('../engine/activity.js'), { random } = Math;
  let began = null;
  // Two who can, one after the other, `minutes` after the first time; idle: of their own accord.
  const asks = async (minutes, idle) => {
    const stage = makeStage({ s: 3, w: 360, h: 140, ...(began !== null && { start: began + minutes * 60000 }) }), visits = [];
    began ??= stage.now();
    try {
      const hosts = [stage.add(man, 'floor', 90), stage.add({ ...man, id: 'another' }, 'floor', 120)];
      stage.add(spider, 'floor', 155);
      Math.random = () => 0.1;
      hooks.playWith = me => { visits.push(me.design.id); return true; };
      for (const host of hosts) { stage.run(host, async g => { host.idle = idle; await ability('silkheart').idle(g); }); await stage.play(200); }
      assert.deepEqual(stage.errors, []);
    } finally { stage.done(); }
    return visits;
  };
  try {
    assert.deepEqual(await asks(0, true), ['tin-man'], 'the second one waits');
    assert.deepEqual(await asks(1, false), ['tin-man', 'another'], 'asked to, each of them does it at once');
    assert.deepEqual(await asks(5, true), [], 'four minutes later it is still too soon');
    assert.deepEqual(await asks(9, true), ['tin-man'], 'eight minutes later one of them may again');
    pace.gatherings = 'never';
    assert.deepEqual(await asks(30, true), [], 'never of their own accord, where nobody is to');
  } finally { pace.gatherings = 'normal'; Math.random = random; }
});
