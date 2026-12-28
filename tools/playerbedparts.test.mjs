// The player skins' bed and the wall round it, as things by themselves (engine/abilities/playerbedparts.js):
// node --test tools/playerbedparts.test.mjs

import test from 'node:test';
import assert from 'node:assert/strict';
import { S, scene, pass, interrupt, kinds, time } from './lib/playerstage.mjs';

const { ownColor } = await import('../engine/abilities/playerblocks.js'), { apart } = await import('../engine/color.js');
const { startRun, Cancelled, env } = await import('../engine/core.js'), { props } = await import('../engine/stage.js'), { initWorld, refreshWorld } = await import('../engine/world.js');
const { makeBed, makeWall, wallPlaces, bedOfOne, bedOfTwo, bedUnder, roomOf, roomFor, sizeOn, sitsIn, clothsFor, OWN, MATTRESS, TALL, WALL } = await import('../engine/abilities/playerbedparts.js');

const quiet = run => run.catch(e => { if (!(e instanceof Cancelled)) throw e; });
const bedOf = (me, plan) => makeBed(me, { ledge: me.anchor.ledge, x: me.x }, plan);
const where = (plan, opts, thick) => { const [me] = scene(opts), spot = roomFor(me, ...roomOf(plan, thick)); return spot && spot.x / S; };
// What is painted, as the boxes round it on screen.
function painted(draw) {
  const { ctx } = env, list = [], at = [[0, 0, 1, 0]], now = change => { at[at.length - 1] = change(...at.at(-1)); };
  const to = (x, y) => { const [x0, y0, k, a] = at.at(-1); return [x0 + k * (x * Math.cos(a) - y * Math.sin(a)), y0 + k * (x * Math.sin(a) + y * Math.cos(a))]; };
  env.ctx = new Proxy({ globalAlpha: 1 }, { set: (t, k, v) => { t[k] = v; return true; }, get: (t, k) => ({
    save: () => at.push(at.at(-1)), restore: () => at.pop(), translate: (x, y) => now((_x, _y, k1, a) => [...to(x, y), k1, a]),
    scale: by => now((x, y, k1, a) => [x, y, k1 * by, a]), rotate: by => now((x, y, k1, a) => [x, y, k1, a + by]),
    fillRect: (x, y, w, h) => { const all = [to(x, y), to(x + w, y), to(x, y + h), to(x + w, y + h)], xs = all.map(q => q[0]), ys = all.map(q => q[1]); list.push({ l: Math.min(...xs), t: Math.min(...ys), r: Math.max(...xs), b: Math.max(...ys), color: t.fillStyle }); } })[k] ?? (k in t ? t[k] : () => {}) });
  try { draw(); } finally { env.ctx = ctx; }
  return list;
}

test('it says what room it needs before it is put down, and none is an answer', () => {
  const one = bedOfOne(), two = bedOfTwo(6);
  assert.deepEqual([one.r - one.l, two.r - two.l], [18, 35], 'how wide they are');
  assert.equal(where(one), 100, 'where it stands');
  assert.equal(where(one, { x1: 20, x: 25 }), 30, 'in from an edge');
  assert.equal(where(one, { x1: 91, x2: 109 }), null, 'a window too narrow for it');
  assert.equal(where(one, { y: 20 }), null, 'at the top of the screen');
  assert.equal(where(one, { x1: 85, x2: 115 }), 100, 'a bed alone fits here');
  assert.equal(where(one, { x1: 85, x2: 115 }, 1), null, '... but not with a wall round it');
  assert.equal(where(two, { x1: 85, x2: 115 }), null, '... nor one for two');
  assert.deepEqual([where(one, { kind: 'text' }), where(one, { sit: false })], [null, null], 'nor on text');
});

test('two beds on one floor stand beside each other', () => {
  const [me, other] = scene({ others: [104] });
  bedOf(me).stands();
  other.anchor.dx = me.anchor.dx; other.x = me.x + 4 * S; me.x = 30 * S; me.anchor.dx = 30 * S;
  const spot = roomFor(other, ...roomOf(bedOfOne()));
  assert.ok(spot && Math.abs(spot.x / S - 100) >= 18, `${spot?.x / S}`);
});

test('one for two has a place for both, on whichever side, and is as wide as they need', () => {
  for (const dir of [1, -1]) for (const half of [3, 4, 6, 9]) {
    const plan = bedOfTwo(half, dir), at = c => dir * (c - plan.head), guest = at(plan.guest), one = bedOfOne(dir);
    assert.ok(Math.sign(guest) === dir && Math.abs(guest) >= OWN.half + half + 1, `${dir} ${half}: beside each other`);
    assert.ok(guest - half > plan.l + 2 && guest + half < plan.r - 2, `${dir} ${half}: between the boards`);
    assert.deepEqual([plan.head, dir > 0 ? plan.l : plan.r], [one.head, dir > 0 ? one.l : one.r], 'its own side stays where it was');
  }
  for (const half of [3, 6, 12]) for (const dir of [1, -1]) {
    const { l, r, head, inside } = bedUnder(half, dir);
    assert.ok(-half >= l + 2 && half <= r - 2 && r - l >= 18 && head === inside / 2 && l === -r, `${half}: all of somebody asleep there is in it, in the middle`);
  }
});

test('everybody is measured by the size they have on that surface, not where they are now', () => {
  const [me, o] = scene({ others: [130] }), on = more => { const { ledge } = me.anchor; return { ...ledge, geom: () => ({ ...ledge.geom(), ...more }) }; };
  assert.deepEqual(sizeOn(me, o, me.anchor.ledge), { half: 4, body: 13, legs: 3, k: 1, alike: false });
  o.size = 2; o.s = 6 * S;                                        // (on something else, where it's bigger still)
  assert.equal(sizeOn(me, o, me.anchor.ledge).k, 1.5);
  assert.equal(sizeOn(me, o, on({ s: 2 })).k, 1, 'both small on a line of text');
  o.size = -2;
  assert.equal(sizeOn(me, o, me.anchor.ledge).half, 2);
});

test('a low one sits higher in it, on its pillow, and of a tall one more is covered', () => {
  const at = body => { const { high, up } = sitsIn({ body }); return { up, over: high - up }; }, all = [5, 6, 9, 13, 18, 22].map(at);
  for (const [k, q] of all.entries()) assert.ok(q.up >= 1 && q.over >= 1 && (!k || q.up <= all[k - 1].up && q.over >= all[k - 1].over), JSON.stringify(all));
  assert.ok(all[0].up >= MATTRESS && all[5].over <= 11, 'half of the tallest still looks out');
  assert.ok(OWN.high - OWN.up === 6 && OWN.up + 13 === TALL, 'of who made it only the head does');
  assert.deepEqual(sitsIn({ body: 13, alike: true }), { high: OWN.high, up: OWN.up }, 'and another player skin lies there as that one does');
});

// Who made it, lying in it.
const lying = me => ({ who: me, k: 1, ...OWN });
test('drawn in two layers, all of it on the pixels of whoever made it: the blanket and the frame in front', async () => {
  for (const dir of [1, -1]) {
    const [me, o] = scene({ others: [150] }), bed = bedOf(me, bedOfTwo(6, dir)), { l, r } = bed;
    assert.equal(painted(() => { bed.draw(time()); bed.drawFront(time()); }).length, 0, 'nothing of it is there yet');
    bed.stands();
    const layers = () => [painted(() => bed.draw(time())), painted(() => bed.drawFront(time()))], tall = list => (me.y - Math.min(...list.map(q => q.t))) / S;
    for (const under of [[], [lying(me)], [lying(me), { who: o, k: 1, c: bedOfTwo(6, dir).guest, half: 6, high: 9 }]]) {
      bed.under = under;
      const [back, front] = layers();
      for (const q of [...back, ...front]) for (const n of [q.l - me.x, q.r - me.x, q.t - me.y, q.b - me.y]) assert.ok(Math.abs(n / S - Math.round(n / S)) < 1e-6 || under.length > 1 && Math.abs(2 * n / S - Math.round(2 * n / S)) < 1e-6, `${dir}: ${JSON.stringify(q)}`);
      assert.deepEqual([Math.min(...front.map(q => q.l)), Math.max(...front.map(q => q.r))].map(x => (x - me.x) / S), [l, r]);
      const own = [ownColor(me, 'main'), ownColor(me, 'bright')], cloth = front.filter(q => own.includes(q.color));
      assert.ok(cloth.length && !back.some(q => own.includes(q.color)), 'the blanket in its own colors, in front');
      assert.equal(tall(front), under.length ? OWN.high : MATTRESS + 1, 'over whoever lies there, or flat');
      assert.ok(tall(back) < TALL && tall(back) > OWN.high && front.every(q => q.b <= me.y), 'nothing under the ground');
    }
  }
});

test('a pillow and a blanket for a very small one: the blanket is no higher than it should be on it', () => {
  for (const high of [1.5, 2.5, 6]) {
    const [me, o] = scene({ others: [104] }), bed = bedOf(me, bedUnder(2, 1, { bare: true, up: 1 }));
    bed.stands();
    bed.under = [{ who: o, k: 1, c: bed.head, half: 2, high }];
    assert.ok((me.y - Math.min(...painted(() => bed.drawFront(time())).map(q => q.t))) / S <= high + 0.5, `${high}`);
  }
});

test('small, it is where it is held, in front; big, it stands on its ground', async () => {
  const [me] = scene(), bed = bedOf(me), hand = { x: me.x + 7 * S, y: me.y - 9 * S }, box = list => [Math.min(...list.map(q => q.l)), Math.max(...list.map(q => q.r)), Math.max(...list.map(q => q.b))];
  bed.size = bed.tiny; bed.held = () => hand;
  assert.equal(painted(() => bed.draw(time())).length, 0);
  const [l, r, b] = box(painted(() => bed.drawFront(time())));
  assert.ok(r - l < 6 * S && l < hand.x && r > hand.x && b === hand.y, `${[l, r, b]}`);
  await Promise.all([bed.grow(startRun(me)), pass(500)]);
  const [l1, r1, b1] = box(painted(() => bed.drawFront(time())));
  assert.deepEqual([(l1 - me.x) / S, (r1 - me.x) / S, b1], [-9, 9, me.y]);
});

test('packed up or broken, at any moment, it is gone, and in the end nothing is left', async () => {
  for (const how of ['packs', 'packs into the pocket', 'breaks']) for (let cut = 20; cut < 900; cut += 80) {
    const [me] = scene(), bed = bedOf(me), g = startRun(me), when = `${how} after ${cut} ms`;
    quiet(bed.grow(g).then(() => bed.widen(g, bedOfTwo(6))));
    await pass(cut);
    await interrupt(me);
    assert.ok(kinds().includes('playerbed'), `${when}: it stands without its maker`);
    if (how === 'breaks') bed.breaks(); else bed.packs({ to: how === 'packs' ? null : () => ({ x: me.x, y: me.y - 6 * S }) });
    if (how === 'breaks') assert.ok(!kinds().includes('playerbed'), when);
    await pass(900);
    assert.deepEqual(kinds(), [], `${when}: left behind`);
  }
});

test('it goes with its window, and breaks when that is gone, or no longer reaches it', async () => {
  for (const ends of [[], [{ x1: 10, x2: 90 }]]) {
    const [me] = scene(), bed = bedOf(me), world = list => { initWorld({ snapshot: () => ({ surfaces: list.map(q => ({ id: 'w', ownerId: 'win', kind: 'edge', y: 50 * S, x1: q.x1 * S, x2: q.x2 * S })), occluders: [], floor: { y: 94 * S, x1: 0, x2: 200 * S }, viewport: { width: 200 * S, height: 100 * S } }) }); refreshWorld(); };
    const wall = makeWall(me, { ledge: me.anchor.ledge, x: me.x }, wallPlaces(bed));
    bed.stands(); wall.stands();
    world([{ x1: 10, x2: 180 }]);
    await pass(32);
    for (const p of [bed, wall]) assert.deepEqual([p.x / S, p.y / S], [110, 50]);
    world(ends);
    await pass(32);
    assert.ok(!kinds().includes('playerbed') && !kinds().includes('playerwall'));
  }
});

test('all of it has to be on its window: narrower than that and it breaks, but not when the window only goes out over the side of the screen or under a notch', async () => {
  const whole = { x1: 10, x2: 180 }, cases = [[[whole], 100], [[{ x1: 10, x2: 106 }], null], [[{ x1: 94, x2: 180 }], null], [[{ x1: 10, x2: 109 }], 100],
    [[{ x1: 0, x2: 85, from: -85 }], 5], [[{ x1: 100, x2: 200, to: 270 }], 190], [[{ x1: 0, x2: 11, from: -85 }], null], [[{ x1: 10, x2: 102 }, { x1: 112, x2: 180, from: 10, edge: 'w' }], 100]];
  const surfaces = list => list.map((q, k) => { const on = { id: k ? `w:${k}` : 'w', ownerId: 'win', kind: 'edge', y: 60 * S, ...q }; for (const end of ['x1', 'x2', 'from', 'to']) if (end in q) on[end] *= S; return on; });
  for (const [list, at] of cases) {
    const [me] = scene(whole), when = JSON.stringify(list);
    let now = [whole];
    initWorld({ snapshot: () => ({ surfaces: surfaces(now), occluders: [], floor: { y: 94 * S, x1: 0, x2: 200 * S }, viewport: { width: 200 * S, height: 100 * S } }) });
    const bed = bedOf(me);
    bed.stands();
    now = list; refreshWorld();
    await pass(32);
    assert.deepEqual([kinds().includes('playerbed'), bed.x / S], [at !== null, at ?? bed.x / S], when);
  }
});

// A wall round a bed at 100, on the top of a window from 10 to 180 that is another one later on (becomes): `keep` of its places, `gone` of its cushions beaten out before that.
async function walled(later, { keep = () => true, gone = () => false, stands = true } = {}) {
  const [me] = scene({ x1: 10, x2: 180 });
  let now = [{ x1: 10, x2: 180 }];
  initWorld({ snapshot: () => ({ surfaces: now.map((q, k) => ({ id: k ? `w:${k}` : 'w', ownerId: 'win', kind: 'edge', y: 60 * S, ...Object.fromEntries(Object.entries(q).map(([key, v]) => [key, key === 'edge' ? v : v * S])) })), occluders: [], floor: { y: 94 * S, x1: 0, x2: 200 * S }, viewport: { width: 200 * S, height: 100 * S } }) });
  const wall = makeWall(me, { ledge: me.anchor.ledge, x: me.x }, wallPlaces(bedOfOne()).filter(keep));
  if (stands) wall.stands();
  for (const b of wall.blocks) if (gone(b)) wall.hit(b);
  const becomes = async (...list) => { now = list; refreshWorld(); await pass(32); };
  if (later) await becomes(later);
  return { me, wall, becomes, stands: props.has(wall) };
}

test('a wall comes down when its window no longer reaches under all of it, but needs no ground where it has no cushions', async () => {
  const left = { keep: p => p.side === -1 }, right = { keep: p => p.side === 1 }, cases = [
    [{ x1: 10, x2: 180 }, {}, true], [{ x1: 10, x2: 119 }, {}, true], [{ x1: 10, x2: 117 }, {}, false], [{ x1: 10, x2: 111 }, {}, false],
    // (Its window's left end is where it's counted from: it goes along with that one.)
    [{ x1: 10, x2: 200, to: 230 }, {}, true],
    [{ x1: 10, x2: 117 }, right, false], [{ x1: 10, x2: 111 }, left, true], [{ x1: 10, x2: 91 }, left, true], [{ x1: 10, x2: 87 }, left, false],
    [{ x1: 10, x2: 111 }, { gone: b => b.x > 10 }, true], [{ x1: 10, x2: 111 }, { gone: b => b.x > 10 && b.row }, false],
  ];
  for (const [later, how, stands] of cases) assert.equal((await walled(later, how)).stands, stands, `${JSON.stringify(later)} ${how.keep ?? ''} ${how.gone ?? ''}`);
  for (const how of [{}, right, left]) {
    const { wall, becomes } = await walled(null, how);
    await becomes({ x1: 10, x2: 102 }, { x1: 106, x2: 180, from: 10, edge: 'w' });
    assert.ok(props.has(wall), `something in front of its window is no end of that ${how.keep ?? ''}`);
  }
  for (const [later, how, stands] of cases) if (!stands) { await walled(later, how); await pass(4000); assert.deepEqual(kinds(), [], 'nothing of it stays behind'); }
});

test('a wall without any cushions, none yet or none any more, keeps no room where its window has ended', async () => {
  for (const how of [{ stands: false }, { gone: () => true }]) {
    const { wall, becomes } = await walled(null, how);
    assert.ok(props.has(wall));
    await becomes({ x1: 10, x2: 90 });
    assert.ok(!props.has(wall));
  }
});

test('a cushion that is still flying when the wall comes down is in no wall afterwards', async () => {
  const { me, wall, becomes } = await walled(null, { stands: false }), last = wall.blocks.findLast(b => b.side === 1 && !b.row);
  for (const b of wall.blocks) if (b !== last) b.t = 1;
  const flies = wall.put(startRun(me), last, { x: me.x, y: me.y - 14 * S });
  await pass(100);
  assert.ok(last.t > 0 && last.t < 1 && last.there);
  await becomes({ x1: 10, x2: 111 });
  await Promise.all([flies, pass(400)]);
  assert.ok(!props.has(wall));
  assert.deepEqual([-1, 0, 1].map(side => wall.next(side)), [null, null, null]);
  assert.deepEqual([last.there, wall.hit(last), wall.blast(me.x, me.y, 99 * S)], [false, false, []]);
});

const TO = me => () => ({ x: me.x, y: me.y - 4 * S });
const loose = wall => wall.blocks.filter(b => b.t === null).length;       // (those that come down have left the wall)

test('while a wall goes into the pocket its window may end where it stood', async () => {
  const { me, wall, becomes } = await walled(null);
  wall.packs({ to: TO(me) });
  await pass(300);
  await becomes({ x1: 10, x2: 111 });
  assert.ok(props.has(wall) && !loose(wall), 'it goes on into the pocket');
  await pass(700);
  assert.deepEqual([kinds(), loose(wall)], [[], 0]);
});

test('on its way into the pocket nobody can hit it, and none that was hit comes back as its window goes', async () => {
  const { me, wall, becomes } = await walled(null), [b] = wall.blocks;
  wall.packs({ to: TO(me) });
  await pass(64);
  const hit = wall.hit(b);
  await becomes();
  assert.ok(!props.has(wall) && !(hit && b.t === null), 'burst, and there once more');
  assert.ok(!hit);
  const again = await walled(null);
  again.wall.packs({ to: TO(again.me) });
  await pass(64);
  assert.deepEqual([again.wall.next(-1), again.wall.next(1), again.wall.blast(again.me.x, again.me.y, 99 * S)], [null, null, []]);
});

test('broken on its way into the pocket, only what is still out comes down, from where it is by then', async () => {
  const { me, wall } = await walled(null), n = wall.blocks.length;
  wall.packs({ to: TO(me) });
  await pass(260 + 40 * 4);
  wall.breaks();
  assert.equal(loose(wall), n - 5);
  const out = wall.blocks.filter(b => b.t === null), far = b => Math.hypot(b.x + b.dx, b.up + b.dup - 4 - 3.5), was = b => Math.hypot(b.x, b.up - 4 - 3.5);
  assert.ok(far(out.at(-1)) < 0.35 * was(out.at(-1)), 'the first of them was nearly there');
  assert.ok(out.every(b => far(b) <= was(b) + 0.01), 'and none is farther from it than it was');
  await pass(4000);
  assert.deepEqual(kinds(), []);
});

test('packed and broken while one is still flying to it, that one goes on from where it was seen last', async () => {
  for (const to of [true, false]) {
    const { me, wall } = await walled(null, { stands: false }), g = startRun(me), b = wall.blocks[0];
    quiet(wall.put(g, b, { x: me.x + 40 * S, y: me.y - 30 * S }));
    await pass(100);
    await interrupt(me);
    // Where the cushions are painted, their middle.
    const seen = () => { const list = painted(() => wall.drawFront(time())), xs = list.flatMap(q => [q.l, q.r]), ys = list.flatMap(q => [q.t, q.b]); return [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2]; };
    const near = (p, q, what) => assert.ok(Math.hypot(p[0] - q[0], p[1] - q[1]) < 2.5 * S, `${what}: ${p} and ${q}`), flying = seen();
    wall.packs(to ? { to: TO(me) } : {});
    near(seen(), flying, 'as it begins to go into the pocket');
    await pass(180);
    const last = seen();
    wall.breaks();
    near([wall.x + (b.x + b.dx) * S, wall.y - (b.up + b.dup) * S], last, 'as it bursts');
    await pass(4000);
    assert.deepEqual(kinds(), []);
  }
});

test('one that stays as it is keeps its scale and all its sizes, whatever size its maker has then', () => {
  const [me] = scene(), bed = bedOf(me), box = () => { const { l, r, t, b } = bed.takes(); return [r - l, b - t]; }, seen = () => { const list = [...painted(() => bed.draw(time())), ...painted(() => bed.drawFront(time()))]; return [Math.min(...list.map(q => q.l)), Math.max(...list.map(q => q.r)), Math.min(...list.map(q => q.t))]; };
  bed.stands();
  const were = [box(), seen()];
  me.s = 2 * S;
  assert.deepEqual(box(), were[0].map(n => 2 * n), 'it goes with its maker');
  me.s = S;
  bed.staysSo();
  me.s = S / 2;
  assert.deepEqual([box(), seen()], were);
});

test('one for two is the same bed, wider, and while it gets so nothing sticks out of it', async () => {
  const [me] = scene(), bed = bedOf(me), two = bedOfTwo(6);
  bed.stands();
  const inIt = () => { const l = bed.x + (bed.l - 0.6) * S, r = bed.x + (bed.r + 0.6) * S; for (const q of [...painted(() => bed.draw(time())), ...painted(() => bed.drawFront(time()))]) assert.ok(q.l >= l && q.r <= r, `${(q.l - bed.x) / S} to ${(q.r - bed.x) / S} in ${bed.l} to ${bed.r}`); };
  await Promise.all([bed.widen(startRun(me), two), pass(600, inIt)]);
  assert.deepEqual([bed.l, bed.r, bed.inside, bed.blanket.to], [two.l, two.r, two.inside, two.inside]);
  assert.deepEqual(bed.pillows.map(q => [q.c, q.w, q.h]), two.pillows.map(q => [q.c, q.w, q.h]));
});

// ---------- whose it is ----------
// Two in these colors ({ A, B, C }: the pretend skin's main color, its shirt and its face), or in a look that moves.
function pairOf(...looks) {
  const two = scene({ others: [140] });
  looks.forEach((look, i) => { const me = two[i]; if (look.moves) me.look = { ...me.look, moves: true }; else me.look = { ...me.look, color: tag => look[tag[1]] ?? look.B }; });
  return two;
}
// The colors of its blanket, empty as it stands there, from its edge down: what is seen where it has one color all across.
function blanketOf(me, cloth) {
  const bed = makeBed(me, { ledge: me.anchor.ledge, x: me.x }, bedOfOne(), cloth && { cloth });
  bed.stands();
  const list = painted(() => bed.drawFront(time())), solid = q => q.color[0] === '#', rows = [];
  for (let up = 6.5; up > 3; up--) { const x = bed.x, y = bed.y - up * S; rows.push(list.filter(q => solid(q) && q.l < x && q.r > x && q.t < y && q.b > y).at(-1)?.color); }
  bed.breaks();
  return rows;
}
const RED = '#C03028', BLUE = '#2858C0', GOLD = '#F0C030', WHITE = '#FFFFFF';

test('two beds that have to be told apart have each its maker\'s main color, or clearly different ones where those are alike', () => {
  const far = (a, b) => apart(a, b) >= 0.2, main = me => ownColor(me, 'main');
  for (const [what, looks, own] of [['two colors', [{ A: RED, B: GOLD }, { A: BLUE, B: GOLD }], true], ['the same skin twice', [{ A: RED, B: GOLD }, { A: RED, B: GOLD }], false], ['nearly the same', [{ A: RED, B: GOLD }, { A: '#B83430', B: GOLD }], false],
    ['all in one color', [{ B: RED, A: RED, C: RED }, { B: RED, A: RED, C: RED }], false], ['all white', [{ B: WHITE, A: WHITE, C: WHITE }, { B: WHITE, A: WHITE, C: WHITE }], false], ['all black', [{ B: '#101010', A: '#101010', C: '#101010' }, { B: '#101010', A: '#101010', C: '#101010' }], false]]) {
    const [a, b] = pairOf(...looks), [one, two] = clothsFor(a, b), [edge, of, stripe, under] = blanketOf(a, one), other = blanketOf(b, two);
    assert.deepEqual([edge, of, under], Array(3).fill(main(a)), `${what}: the first one has its own`);
    assert.equal(stripe !== of, looks[0].A !== looks[0].B, `${what}: a stripe on it, of whatever else it wears`);
    assert.equal(other[1] === main(b), own, `${what}: ${other}`);
    assert.deepEqual([other[0], other[3]], [other[1], other[1]], `${what}: all of the blanket`);
    assert.ok(far(of, other[1]), `${what}: ${of} and ${other[1]}`);
  }
});

test('two whose colors keep moving have blankets that don\'t, so they never come past each other', async () => {
  const [a, b] = pairOf({ moves: true }, { moves: true }), rainbow = [RED, GOLD, BLUE, WHITE, '#101010'];
  for (const me of [a, b]) me.look = { ...me.look, color: () => rainbow[Math.floor(time() / 100) % rainbow.length] };
  const cloths = clothsFor(a, b);
  for (let i = 0; i < 6; i++) {
    const [one, two] = [a, b].map((me, k) => blanketOf(me, cloths[k])[1]);
    assert.ok(apart(one, two) >= 0.2, `${one} and ${two}`);
    await pass(100);
  }
});

test('without being asked for another one a bed has the blanket it always had: the bright color, and an edge of linen', () => {
  const [a] = pairOf({ A: RED, B: GOLD, C: '#E8B890' }, { A: BLUE, B: GOLD }), rows = blanketOf(a);
  assert.deepEqual(rows, ['#FBF6EC', '#FBF6EC', '#D9CFBE', ownColor(a, 'bright')]);
  assert.notEqual(ownColor(a, 'bright'), ownColor(a, 'main'));
});

// ---------- the wall ----------
const wallOf = (opts, how) => { const [me] = scene(), bed = bedOf(me), wall = makeWall(me, { ledge: me.anchor.ledge, x: me.x }, wallPlaces(bed, opts), how); wall.stands(); return { me, bed, wall }; };

test('the wall is round the bed: both sides and the top, one or two thick, nothing of it in the bed, and as high as ever', () => {
  assert.deepEqual([WALL, roomOf(bedOfOne(), 1)], [19, [20, 20, 28]]);
  for (const thick of [1, 2]) {
    const { bed, wall } = wallOf({ thick }), b = bed.takes(), [left, right, tall] = roomOf(bed, thick), all = wall.takes();
    assert.ok(all.l >= wall.at().x - left * S - 1 && all.r <= wall.at().x + right * S + 1 && all.b - all.t <= tall * S, 'it keeps to the room that was asked for');
    for (const q of wall.blocks) { const box = wall.boxOf(q); assert.ok(q.side ? (q.side < 0 ? box.r <= b.l + 1 : box.l >= b.r - 1) : box.b <= b.t + 1, `${thick}: ${JSON.stringify(q)}`); }
    assert.deepEqual([-1, 0, 1].map(side => wall.blocks.filter(q => q.side === side && q.layer === 0).length > 2), [true, true, true]);
    assert.equal(new Set(wall.blocks.map(q => q.layer)).size, thick);
  }
  assert.ok(wallOf({ thick: 1 }).wall.blocks.length <= 12);
});

test('each of its cushions takes its hits, and the way is open when the last one in it is gone', async () => {
  const { me, wall } = wallOf({ thick: 2 }, { hits: 2 });
  const first = wall.next(-1);
  assert.deepEqual([first.side, first.layer, first.row], [-1, 1, 0], 'the outer one on the ground');
  assert.equal(wall.hit(first), false);
  assert.ok(first.there && first.left === 1);
  assert.equal(wall.hit(first), true);
  assert.ok(!first.there && !wall.hit(first), 'gone once');
  let n = 0;
  for (let b; (b = wall.next(-1, { tall: 12 })); n++) wall.hit(b, 3);
  assert.ok(n >= 3 && wall.next(1) && wall.next(0), `${n}: the other ways are still shut`);
  assert.ok(wall.blocks.some(b => b.side < 0 && b.there), 'what is over its head stays');
  assert.equal(wall.next(0, { x: me.x }).layer, 1);
  await pass(400);
});

test('several at once, round a point', () => {
  const { wall } = wallOf({}, { hits: 2 }), q = wall.boxOf(wall.blocks[0]), x = (q.l + q.r) / 2, y = (q.t + q.b) / 2;
  assert.deepEqual(wall.blast(x, y, 1), []);
  assert.deepEqual(wall.blast(x, y, 1), [wall.blocks[0]]);
  const gone = wall.blast(x, y, 9 * S, 2);
  assert.ok(gone.length >= 1 && gone.every(b => b.side === -1), `${gone.length}`);
});

test('a wall goes up cushion by cushion, and comes down at any moment', async () => {
  for (const how of ['packs', 'breaks']) for (const cut of [10, 200, 700, 1500]) {
    const [me] = scene(), bed = bedOf(me), wall = makeWall(me, { ledge: me.anchor.ledge, x: me.x }, wallPlaces(bed)), g = startRun(me);
    bed.breaks();
    quiet((async () => { for (const b of wall.blocks) await wall.put(g, b, { x: me.x, y: me.y - 14 * S }, { ms: 120 }); })());
    await pass(cut);
    await interrupt(me);
    assert.ok(cut < 150 || wall.blocks.some(b => b.there) && (cut > 1400 || !wall.blocks.every(b => b.there)), `${cut}`);
    wall[how]();
    await pass(4000);
    assert.deepEqual(kinds(), [], `${how} after ${cut} ms`);
  }
});

test('while nobody touches it a wall is one picture', async () => {
  const { me, wall } = wallOf({ thick: 1 }, { hits: 3 }), count = () => painted(() => wall.drawFront(time())).length;
  await pass(32);
  assert.equal(count(), 0, 'nothing painted cushion by cushion');
  wall.hit(wall.blocks[2]);
  assert.ok(count() > 10, 'the one that was hit is, for a moment');
  await pass(500);
  assert.equal(count(), 0);
  assert.ok(props.has(wall) && me);
});
