// The player skins' bed, as a thing by itself (engine/abilities/playerbedparts.js):
// node --test tools/playerbedparts.test.mjs

import test from 'node:test';
import assert from 'node:assert/strict';
import { S, scene, pass, interrupt, kinds, time } from './lib/playerstage.mjs';

const { ownColor } = await import('../engine/abilities/playerblocks.js'), { apart } = await import('../engine/color.js');
const { startRun, Cancelled, env } = await import('../engine/core.js'), { initWorld, refreshWorld } = await import('../engine/world.js');
const { makeBed, bedOfOne, bedOfTwo, bedUnder, roomOf, roomFor, sizeOn, sitsIn, clothsFor, OWN, MATTRESS, TALL } = await import('../engine/abilities/playerbedparts.js');

const quiet = run => run.catch(e => { if (!(e instanceof Cancelled)) throw e; });
const bedOf = (me, plan) => makeBed(me, { ledge: me.anchor.ledge, x: me.x }, plan);
const where = (plan, opts) => { const [me] = scene(opts), spot = roomFor(me, ...roomOf(plan)); return spot && spot.x / S; };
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
  assert.equal(where(two, { x1: 85, x2: 115 }), null, '... but not one for two');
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
    bed.stands();
    world([{ x1: 10, x2: 180 }]);
    await pass(32);
    assert.deepEqual([bed.x / S, bed.y / S], [110, 50]);
    world(ends);
    await pass(32);
    assert.ok(!kinds().includes('playerbed'));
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
function blanketOf(me) {
  const bed = bedOf(me);
  bed.stands();
  const list = painted(() => bed.drawFront(time())), solid = q => q.color[0] === '#', rows = [];
  for (let up = 6.5; up > 3; up--) { const x = bed.x, y = bed.y - up * S; rows.push(list.filter(q => solid(q) && q.l < x && q.r > x && q.t < y && q.b > y).at(-1)?.color); }
  bed.breaks();
  return rows;
}
// A color that is picked for one of two, as the fight for two beds dyes it (playerbedfight.js).
const colorOf = (me, { of }) => ({ white: '#F6F0E6', dark: '#474C63' })[of] ?? ownColor(me, of);
const RED = '#C03028', BLUE = '#2858C0', GOLD = '#F0C030', WHITE = '#FFFFFF';

test('two beds that have to be told apart have each its maker\'s main color, or clearly different ones where those are alike', () => {
  const far = (a, b) => apart(a, b) >= 0.2, main = me => ownColor(me, 'main');
  for (const [what, looks, own] of [['two colors', [{ A: RED, B: GOLD }, { A: BLUE, B: GOLD }], true], ['the same skin twice', [{ A: RED, B: GOLD }, { A: RED, B: GOLD }], false], ['nearly the same', [{ A: RED, B: GOLD }, { A: '#B83430', B: GOLD }], false],
    ['all in one color', [{ B: RED, A: RED, C: RED }, { B: RED, A: RED, C: RED }], false], ['all white', [{ B: WHITE, A: WHITE, C: WHITE }, { B: WHITE, A: WHITE, C: WHITE }], false], ['all black', [{ B: '#101010', A: '#101010', C: '#101010' }, { B: '#101010', A: '#101010', C: '#101010' }], false]]) {
    const [a, b] = pairOf(...looks), cloths = clothsFor(a, b), [one, two] = [colorOf(a, cloths[0]), colorOf(b, cloths[1])];
    assert.equal(one, main(a), `${what}: the first one has its own`);
    assert.equal(two === main(b), own, `${what}: ${two}`);
    assert.ok(far(one, two), `${what}: ${one} and ${two}`);
  }
});

test('two whose colors keep moving have ones that don\'t, so they never come past each other', async () => {
  const [a, b] = pairOf({ moves: true }, { moves: true }), rainbow = [RED, GOLD, BLUE, WHITE, '#101010'];
  for (const me of [a, b]) me.look = { ...me.look, color: () => rainbow[Math.floor(time() / 100) % rainbow.length] };
  const cloths = clothsFor(a, b);
  for (let i = 0; i < 6; i++) {
    const [one, two] = [a, b].map((me, k) => colorOf(me, cloths[k]));
    assert.ok(apart(one, two) >= 0.2, `${one} and ${two}`);
    await pass(100);
  }
});

test('its blanket is in the bright color, with an edge of linen', () => {
  const [a] = pairOf({ A: RED, B: GOLD, C: '#E8B890' }, { A: BLUE, B: GOLD }), rows = blanketOf(a);
  assert.deepEqual(rows, ['#FBF6EC', '#FBF6EC', '#D9CFBE', ownColor(a, 'bright')]);
  assert.notEqual(ownColor(a, 'bright'), ownColor(a, 'main'));
});
