// The covers of blocks round two beds as something that is there (engine/abilities/playerground.js) and the room for them (playerbedroom.js): nobody goes
// through one, one stands on it at its real height, falls when its block goes, and nothing comes where somebody is. First step by step, then in
// whole duels, whatever the two do in them.
//
//   node --test tools/playerground.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { designs, live } from './lib/live.mjs';
import { testDesign } from './skin/test-design.mjs';

const gardener = testDesign('gardener'), knight = testDesign('knight');
for (const design of [gardener, knight]) designs[design.id] = design;
const { makeGround, wide } = await import('../engine/abilities/playerground.js'), { COVERED, inTheWay, placeFor } = await import('../engine/abilities/playerbedroom.js');
const { makeFeet } = await import('../engine/abilities/playerbedfeet.js'), { clockNow } = await import('../engine/clock.js');
const { COVERS } = await import('../engine/abilities/playercover.js'), { DRAWN } = await import('../engine/abilities/playerfight.js');
const { duelOn } = await import('../engine/duel.js'), { FLOOR } = await import('../engine/world.js'), { baseOf } = await import('../engine/travel.js');
const { hooks } = await import('../engine/hooks.js'), { props } = await import('../engine/stage.js'), { env, tick, wait } = await import('../engine/core.js');
DRAWN.beds = false;

const S = 6, B = 9 * S, H = 900, GROUND = 880;
const SCREEN = { width: 1700, height: H, size: S, surfaces: [{ id: 'floor', kind: 'floor', x1: 0, x2: 1700, y: GROUND }], options: { gatherings: 'never' } };
const full = (cover, now) => { for (const b of cover.blocks) if (!b.there) cover.put(b, now); };
const height = me => (me.shapes.normal.bh + me.shapes.normal.leg) * me.s;
// How deep somebody is in a block, without its arms: the smaller way out of it, screen pixels.
function deep(ground, me) {
  const w = me.shapes.normal.bw / 2 * me.s, up = ground.feet(me);
  return Math.max(0, ...ground.boxes().map(b => Math.min(me.x + w - b.l, b.r - me.x + w, up + height(me) - b.b, b.t - up)));
}

// Two of them on the floor with a cover in the middle of it, for a script of ours: script({ world, ground, cover, A, gA, B, gB, D, goesTo }).
async function scene(name, script, { kind = 'wool', room = 2, at = 700 } = {}) {
  const world = await live([gardener.id, knight.id], { ...SCREEN, seed: name });
  try {
    const [A, C] = [gardener.id, knight.id].map(id => world.me(id));
    await world.until(() => A.idle && C.idle, 9000);
    world.place(gardener.id, 'floor', 300); world.place(knight.id, 'floor', 1400);
    let done = false, wrong = null;
    assert.ok(hooks.playWith(A, [C], async ([gA, gC]) => {
      const D = { fighters: [A, C], f: new Map([A, C].map(me => [me, { act: null }])) }, ground = D.ground = makeGround(D, FLOOR), eye = { kind: 'eye', draw: now => ground.keeps(now) };
      props.add(eye);
      const cover = ground.raises(A, { at, dir: 1, kind, room });
      full(cover, world.now - 5000);
      try { await script({ world, ground, cover, A, gA, C, gC, D }); } catch (e) { wrong = e; }
      done = true;
      ground.ends(); cover.leaves(); props.delete(eye);
    }));
    await world.until(() => done, 60000);
    if (wrong) throw wrong;
    await world.until(() => A.idle && C.idle, 20000);
    for (const me of [A, C]) assert.ok(me.anchor?.ledge === FLOOR && Math.abs(me.y - GROUND) < 1, 'back on the floor');
    assert.deepEqual([...props].filter(p => p.kind === 'playercover'), []);
    assert.deepEqual(world.errors.map(e => String(e?.stack ?? e)), []);
  } finally { await world.close(); }
}
test('only the chips in front of a standing bed fly clear within 150 ms', () => scene('chips', async ({ ground, A }) => {
  for (const dir of [-1, 1]) for (const how of ['mined', 'blown', 'burnt']) {
    for (const [at, up, near, bed] of [[0, 0, 1, true], [1, 0, 2, true], [2, 0, 1, true], [0, 1, 1, true], [1, 0, 1, false]]) {
      const cover = ground.raises(A, { at: 1000, dir, kind: 'wool' }), b = cover.block(at, up, near);
      const { ctx } = env, translate = ctx.translate, chips = [];
      try {
        assert.ok(cover.put(b, 1));
        if (!bed) cover.breaks(2);
        if (how === 'mined') { cover.works(A, b, 3); cover.works(A, b, 1000); }
        else if (how === 'blown') cover.blast(b, 1000);
        else cover.fire(b, 1000);
        assert.ok(!b.there);
        ctx.translate = x => chips.push((x - cover.prop.x) / A.s);
        cover.prop.drawFront(1100);
        const clears = bed && !up && at < 2;
        assert.equal(chips.length, clears ? 3 : 9);
        if (clears) assert.ok(chips.every(x => dir > 0 ? x > at * 9 : x < (at - 1) * 9));
        chips.length = 0;
        cover.prop.drawFront(1150);
        assert.equal(chips.length, clears ? 0 : 9);
      } finally { ctx.translate = translate; cover.leaves(); }
    }
  }
}));

// Moved by hand, as an attack does: there at once.
const moved = async (g, to) => { Object.assign(g.me, to); await tick(g); await tick(g); };

test('nobody gets through it, however far it goes in one frame, from both sides and in the air', () => scene('stopped', async ({ ground, A, gA }) => {
  const left = 700 - 3 * B - wide(A), right = 700 + 3 * B + wide(A);
  for (const [from, by] of [[300, 30], [300, 250], [300, 900], [1100, -30], [1100, -250], [1100, -900]]) {
    ground.puts(A, from); A.moving = true;
    await moved(gA, { x: from + by });
    assert.ok(Math.abs(A.x - (by > 0 ? Math.min(left, from + by) : Math.max(right, from + by))) < 1, `${from} ${by}: ${A.x}`);
    assert.equal(deep(ground, A), 0);
  }
  // (In a jump that isn't high enough for the second step, against the second step.)
  ground.puts(A, 300); A.moving = true;
  await moved(gA, { jump: 1.5 * B });
  await moved(gA, { x: 1100 });
  assert.ok(Math.abs(A.x - (700 - 2 * B - wide(A))) < 1, `${A.x}`);
  // (Over all of it, it gets to the other side.)
  await moved(gA, { x: 300 });
  await moved(gA, { jump: 4 * B });
  await moved(gA, { x: 1100 });
  assert.equal(A.x, 1100);
}));

test('one stands on it at its real height, on every step of it, and goes as far as that step', () => scene('stands', async ({ ground, cover, A, gA }) => {
  for (const [at, high] of [[-2, 1], [-1, 2], [0, 3], [1, 3], [2, 2], [3, 1]]) {
    const x = 700 + (at - 0.5) * B;
    assert.equal(ground.top(x).high, high * B);
    ground.puts(A, x);
    // (To the open edge its middle can go, and beside the next step up it stays clear of that, from the first moment.)
    const { lo, hi, up } = ground.free(A, A.anchor.ledge), top = high === 3, there = Math.min(hi, Math.max(lo, x));
    assert.deepEqual([up, lo, hi], [true, top ? 700 - B : at < 1 ? x - B / 2 : x - B / 2 + wide(A), top ? 700 + B : at < 1 ? x + B / 2 - wide(A) : x + B / 2]);
    assert.equal(A.x, there);
    for (let k = 0; k < 5; k++) await tick(gA);
    assert.deepEqual([A.y, A.jump, A.x], [GROUND - high * B, 0, there], `column ${at}`);
  }
  assert.equal(ground.top(300).high, 0);
  assert.equal(cover.columns.length, 6);
}));

test('when the block under it goes it falls at once onto the next thing there, and what it was doing ends', () => scene('falls', async ({ world, ground, cover, A, gA, D }) => {
  const x = 700 + 0.5 * B, takes = up => { for (const b of cover.blocks) if (b.at === 1 && b.up === up && b.near >= 0) b.there = false; ground.changed(); };
  ground.puts(A, x);
  await tick(gA);
  for (const up of [2, 1]) {
    const act = D.f.get(A).act = { cut: false };
    takes(up);
    assert.deepEqual([A.anchor, A.moving, act.cut, A.y], [null, true, true, GROUND - (up + 1) * B]);
    let last = A.y, frames = 0;
    while (ground.feet(A) > up * B + 1 && frames++ < 60) { await tick(gA); assert.ok(A.y >= last && deep(ground, A) < S, `${deep(ground, A)}`); last = A.y; }   // (it slides into the hole)
    assert.ok(frames > 3 && frames < 40, `${frames} frames`);
    assert.equal(ground.feet(A), up * B);
    for (let k = 0; k < 5; k++) await tick(gA);
    assert.equal(ground.feet(A), up * B, 'and stays there');
    ground.puts(A, x);
    assert.equal(A.y, GROUND - up * B);
  }
  // (The last one: onto the bed, and without the bed onto the ground.)
  takes(0);
  await world.until(() => Math.abs(ground.feet(A) - 6 * S) < 1, 2000);
  cover.breaks(world.now); ground.puts(A, x);
  assert.equal(A.y, GROUND);
}));

test('one that jumps down onto it stands on it for good, not in it', () => scene('lands', async ({ ground, A, gA }) => {
  const x = 700 + 2.5 * B;
  Object.assign(A, { moving: false });
  ground.puts(A, x);
  A.anchor = { ledge: FLOOR, dx: x, rest: 'stand' }; A.y = GROUND; A.jump = 2 * B;             // (a jump that began on the ground)
  await tick(gA);
  for (const jump of [1.6 * B, 1.2 * B, 0.7 * B, 0.2 * B]) { A.jump = jump; await tick(gA); assert.ok(ground.feet(A) >= B - 0.01, `${jump}: ${ground.feet(A)}`); }
  A.jump = 0;
  for (let k = 0; k < 3; k++) await tick(gA);
  assert.deepEqual([ground.has(A.anchor.ledge), A.anchor.ledge === FLOOR, A.y, A.jump], [true, false, GROUND - B, 0]);
}));

test('no block comes where somebody is, not even where it is going in this frame', () => scene('taken', async ({ world, ground, cover, A, gA }) => {
  const front = [cover.block(3, 0, 0), cover.block(3, 0, 1)].filter(Boolean), x = 700 + 2.5 * B;
  for (const b of front) b.there = false;
  ground.changed();
  ground.puts(A, x);
  await tick(gA);
  for (const b of front) assert.equal(cover.put(b, world.now), false);
  A.moving = true; A.x = 1100;                                                                // (put elsewhere, but still drawn there)
  assert.equal(cover.put(front[0], world.now), false);
  await tick(gA); await tick(gA);
  for (const b of front) assert.equal(cover.put(b, world.now), true);
}));

test('thrown at it one stops at its face and comes down before it; a leap gets up on every step and down again', () => scene('flies', async ({ ground, A, gA }) => {
  ground.puts(A, 350);
  const got = await ground.flies(gA, { vx: 160, vy: 90, turns: 1 });
  assert.equal(got.ledge === FLOOR ? 0 : got.high, got.high);
  assert.ok(got.side === 1 && A.rot === 0, `${got.side} ${A.rot}`);
  for (const at of [-2, -1, 1, 2, 3]) {
    ground.puts(A, 450);
    assert.equal(await ground.climbs(gA, 700 + (at - 0.5) * B), true, `up to ${at}`);
    // (As high as asked for; along up there it goes by itself.)
    assert.deepEqual([ground.feet(A), ground.top(A.x).high], Array(2).fill(ground.top(700 + (at - 0.5) * B).high));
    assert.ok(deep(ground, A) < 1);
    assert.equal(await ground.climbs(gA, 1000), true, `down from ${at}`);
    assert.ok(A.anchor.ledge === FLOOR && Math.abs(A.x - 1000) < 4 * S);
  }
}));

// (makeFeet of playerbedfeet.js, with the step of a duel: as far as the ground says.)
test('one that runs gets from the lowest step onto a block right beside it that is as high, and down behind that', () => scene('over the seam', async ({ ground, A, gA, C, D }) => {
  D.support = { face() {}, step(_, me, dx) {
    const { ledge } = me.anchor, [lo, hi] = ground.within(me, ledge, 0, 1700), from = me.x;
    me.x = Math.max(lo, Math.min(hi, me.x + dx)); me.anchor = { ledge, dx: me.x - ledge.geom().x1, rest: 'stand' };
    return me.x - from;
  } };
  const q = { me: A, s: A.s, dir: 1, f: D.f.get(A), arm: [0, 0] }, r = { me: C, s: C.s, dir: -1, f: D.f.get(C), arm: [0, 0] };
  Object.assign(q, { foe: r }); Object.assign(r, { foe: q });
  const feet = makeFeet(D, ground, [q, r], it => (it === q ? 300 : 1400)), edge = 700 + 3 * B, off = ground.adds({ columns: [1], room: 0, solid: (_, up) => up === 0 }, { at: edge, s: S });
  ground.changed(); ground.puts(A, edge - B / 2);
  assert.ok(Math.abs(ground.feet(A) - B) < 1, 'it stands on the lowest step');
  A.moving = true;
  Object.assign(q.b, { on: true, go: 80 });
  let high = Infinity;
  for (let k = 0; k < 60 && A.x < edge + B * 2.5; k++) { feet.frame(q, clockNow(), 1 / 60); if (A.x < edge + B - 2 * S) high = Math.min(high, ground.feet(A)); await tick(gA); }
  assert.ok(A.x > edge + B * 2, `it got as far as ${A.x}, the seam is at ${edge}`);
  assert.ok(high > B - S, `and never into them: ${high}`);
  q.b.go = 0;
  for (let k = 0; k < 60 && q.b.air; k++) { feet.frame(q, clockNow(), 1 / 60); await tick(gA); }
  assert.ok(ground.feet(A) < 1, 'behind them it is down again');
  off();
}));

test('something is between two of them where a block is', () => scene('between', async ({ ground, cover, world }) => {
  const y = GROUND - 8 * S;
  assert.equal(ground.between({ x: 400, y }, { x: 1000, y }), true);
  assert.equal(ground.between({ x: 400, y: GROUND - 4 * B }, { x: 1000, y: GROUND - 4 * B }), false);
  assert.equal(ground.between({ x: 900, y }, { x: 1300, y }), false);
  cover.blast({ at: 3, up: 0, near: 1 }, world.now);
}));

test('a cover that is gone, or all of it: nobody is left up there', () => scene('gone', async ({ ground, cover, A, gA }) => {
  ground.puts(A, 700);
  await tick(gA);
  cover.leaves(); cover.leaves();
  assert.deepEqual([A.anchor, A.moving, ground.boxes().length], [null, true, 0]);
}));

// ---------- in whole duels ----------
// Two covers with the lane in the middle, built as soon as nobody stands there. each(k, world, D, ground, covers): in every frame.
async function fight(seed, { surface = 'floor', kinds = ['wool', 'glass'], room = 2, each = () => {} } = {}) {
  const top = surface === 'floor' ? GROUND : 600, world = await live([gardener.id, knight.id], { ...SCREEN, seed, surfaces: [...SCREEN.surfaces, { id: 'window', kind: 'edge', x1: 100, x2: 1600, y: 600 }] });
  try {
    world.place(gardener.id, surface, 700); world.place(knight.id, surface, 900);
    await world.play(200);
    world.runtime.commands.startDuel(world.me(gardener.id), world.me(knight.id));
    let D = null, frames = 0, worst = 0, up = 0, big = false;
    await world.until(() => (D ??= duelOn()) && D.endAt < Infinity, 20000);
    const [L, R] = [...D.fighters].sort((a, b) => a.x - b.x), base = baseOf(L.anchor), x1 = base.geom().x1, ground = D.ground = makeGround(D, base);
    const covers = [[L, 520, 1, kinds[0]], [R, 1080, -1, kinds[1]]].map(([me, x, dir, kind]) => ground.raises(me, { at: x - x1, dir, kind, room }));
    const eye = { kind: 'eye', drawFront() {
      frames++;
      // (A big attack has the screen to itself, and the duel is over with it.)
      if (big ||= !!D.ultra?.on) return;
      for (const me of D.fighters) {
        if (me.alpha < 0.5 || me.held || !base.geom()) continue;
        worst = Math.max(worst, deep(ground, me));
        if (me.anchor && me.anchor.ledge !== base) up++;
      }
    } };
    props.add(eye);
    for (let k = 0; duelOn() && !D.result && k < 5000; k++) { await world.frame(); if (k < 300) for (const c of covers) full(c, world.now); each(k, world, D, ground, covers); }
    ground.ends(); ground.ends();
    for (const c of covers) c.leaves();
    props.delete(eye);
    await world.until(() => !duelOn(), 30000);
    await world.until(() => D.fighters.every(me => me.idle && me.anchor?.ledge.geom()), 30000);
    assert.equal(D.ground, null);
    assert.deepEqual(world.errors.map(e => String(e?.stack ?? e)), [], seed);
    return { D, frames, worst, up, top };
  } finally { await world.close(); }
}

test('whatever two of them do in a duel, neither gets into a cover', async () => {
  for (const [i, kinds] of [['wool', 'hotdog'], ['stone', 'obsidian'], ['glass', 'wool'], ['hotdog', 'stone']].entries()) for (const surface of ['floor', 'window']) {
    const { worst, frames } = await fight(`covers ${i} ${surface}`, { surface, kinds, room: i % 2 ? 1 : 2 });
    // (Going after the other one it can touch a corner of it on the way up, as below.)
    assert.ok(frames > 60 && worst < 3 * S, `${kinds} ${surface}: ${worst.toFixed(1)} deep in ${frames} frames`);
  }
});

test('up on the covers, with their blocks going and coming, they fight on and come down again', async () => {
  let falls = 0, frames = 0;
  for (let i = 0; i < 6; i++) {
    const { worst, up } = await fight(`tops ${i}`, { surface: i % 2 ? 'window' : 'floor', kinds: [COVERS[i % COVERS.length], 'wool'], each(k, world, D, ground, covers) {
      const n = Math.floor(k / 50), me = D.fighters[n % 2], cover = covers[(n >> 1) % 2];
      if (k < 310 || k % 50) return;
      if (n % 3 === 0 && me.anchor && !me.moving && !D.f.get(me).heldBy) ground.puts(me, cover.prop.x + (n % 2 ? 20 : -20));
      if (n % 3 === 1) for (const o of D.fighters) for (const c of covers) {
        const at = Math.floor((o.x - c.prop.x) / B) + 1, high = Math.round(ground.feet(o) / B) - 1;
        if (o.anchor && o.anchor.ledge !== ground.base && c.solid(at, high)) { for (const b of c.blocks) if (b.at === at && b.up === high && b.near >= 0) b.there = false; ground.changed(); falls++; assert.ok(!o.anchor || o.moving); }
      }
      if (n % 3 === 2) full(cover, world.now);
    } });
    frames += up;
    assert.ok(worst < 3 * S, `${worst.toFixed(1)} deep`);
  }
  assert.ok(frames > 1000 && falls > 10, `${frames} frames up there, ${falls} blocks gone from under somebody`);
});

test('the window goes, or somebody is picked up, while they are on a cover: a clean end', async () => {
  for (const how of ['closes', 'taken', 'run']) {
    await fight(`ends ${how}`, { surface: 'window', each(k, world, D, ground, covers) {
      if (k === 320) for (const [i, me] of D.fighters.entries()) if (me.anchor && !me.moving) ground.puts(me, covers[i].prop.x);
      if (k !== 330) return;
      if (how === 'closes') world.screen.surfaces = world.screen.surfaces.filter(s => s.id !== 'window');
      if (how === 'taken') world.pickUp(gardener.id)();
      if (how === 'run') world.runtime.commands.run(world.me(knight.id), async g => { await wait(300, g); });
    } });
  }
});

// ---------- the room for it ----------
test('full covers where there is room, small ones where there is less, else none: with how high they are with their hats on', async () => {
  const world = await live([gardener.id, knight.id, 'cat'], { ...SCREEN, seed: 'room', surfaces: [...SCREEN.surfaces, { id: 'window', kind: 'edge', x1: 100, x2: 1600, y: 600 }] });
  try {
    const [A, C, cat] = [gardener.id, knight.id, 'cat'].map(id => world.me(id)), D = { fighters: [A, C] }, line = world.screen.surfaces[1];
    world.place('cat', 'floor', 100);
    const room = async (wide, y = 600) => {
      Object.assign(line, { x1: 100, x2: 100 + wide * S, y });
      await world.play(100);
      world.place(gardener.id, 'window', 100 + 20 * S); world.place(knight.id, 'window', 100 + wide * S - 20 * S);
      await world.play(50);
      return placeFor(D, COVERED)?.size.room ?? 0;
    };
    assert.deepEqual([await room(240), await room(168), await room(166), await room(112), await room(110)], [2, 2, 1, 1, 0]);
    assert.deepEqual([await room(240, 74 * S), await room(240, 64 * S), await room(240, 50 * S)], [2, 1, 0], 'over them');
    // Where all of it is, and that both sides fit.
    await room(240);
    const place = placeFor(D, COVERED), [l, r] = place.sides;
    assert.deepEqual([l.me, l.dir, r.me, r.dir], [A, 1, C, -1]);
    const lane = (r.at - l.at) / S - 54;
    assert.ok(place.from >= 0 && place.to <= 240 * S && lane >= 60 && l.at - 27 * S >= place.from - 0.01 && r.at + 27 * S <= place.to + 0.01, `${lane}`);
    // Somebody asleep in the middle of it can't be asked to go; whoever just stands there can.
    world.place('cat', 'window', 100 + 120 * S);
    await world.play(50);
    assert.equal(placeFor(D, COVERED).size.room, 2);
    assert.equal(inTheWay(D, placeFor(D, COVERED)), true);
    cat.sleeping = true;
    assert.notEqual(placeFor(D, COVERED)?.size.room, 2);
    cat.sleeping = false;
    assert.deepEqual(world.errors, []);
  } finally { await world.close(); }
});
