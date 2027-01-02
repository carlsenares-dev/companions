// The player skins' nights (engine/abilities/playerbed.js): in their own bed, in their fort, sharing the bed, and giving somebody
// one, in the real runtime, each broken off at any moment:   node --test tools/playerbed.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { live, designs } from './lib/live.mjs';
import { liftOf } from '../engine/companion.js';
import { freeBeside } from '../engine/apart.js';
import { clickBoxes } from '../engine/clickable.js';
import { crooked } from './lib/pretend-stage.mjs';
import { testDesign } from './skin/test-design.mjs';

for (const key of ['gardener', 'soot', 'keeper']) designs[`skin-${key}`] = testDesign(key);
const SKIN = 'skin-gardener', OTHER = 'skin-soot', THIRD = 'skin-keeper', S = 4;
const { can, possible } = await import('../engine/catalog.js'), acts = await import('../engine/acts.js'), { pace } = await import('../engine/activity.js');
const { loadAbilities } = await import('../engine/abilities.js');
await loadAbilities([SKIN, OTHER, THIRD].map(id => designs[id]));
const { guestFor, asks } = await import('../engine/abilities/playerbedshare.js'), { sleeperFor } = await import('../engine/abilities/playerbedgift.js');
const { bedOf, booked } = await import('../engine/abilities/playerbedtime.js'), { sizeOn, bedOfOne, makeBed } = await import('../engine/abilities/playerbedparts.js');

// These, each at a place on a window, or on the floor (its x, in companion pixels), at rest.
let start = 100000;
async function stage(at, { on = 'window', ...more } = {}) {
  const w = await live(Object.keys(at), { surfaces: [{ id: 'window', kind: 'edge', x1: 100, x2: 1500, y: 500 }], start: start += 1e6, ...more });
  await w.play(200);
  for (const [id, x] of Object.entries(at)) w.place(id, on, x * S);
  w.nap = (...ids) => { for (const id of ids) w.runtime.commands.run(w.me(id), g => acts.nap(g, w.runtime.inspect.state)); };
  // The night it chooses with these random numbers (a guest: under 1/2, if there is one; its fort: under 1/3).
  w.choose = async (id, ...numbers) => { const me = w.me(id), real = Math.random; w.nap(id); await w.play(700); Math.random = () => (numbers.length ? numbers.shift() : (Math.random = real)()); await w.until(() => numbers.length === 0 || kinds(w).length, 3000); Math.random = real; return me; };
  return w;
}
const kinds = w => [...w.runtime.inspect.props].map(p => p.kind);
const beds = w => [...w.runtime.inspect.props].filter(p => p.kind === 'playerbed');
const run = (w, id) => w.runtime.commands.run(w.me(id), async () => {});
// Whoever still sleeps is woken; then everybody stands there as ever and nothing is left.
async function clean(w, when) {
  for (const me of w.runtime.inspect.cast) if (me.napping) me.wakeRequest = true;
  try { await w.until(() => w.runtime.inspect.cast.every(me => me.idle && !me.held), 32000); } catch { assert.fail(`${when}: ${w.runtime.inspect.cast.filter(me => !me.idle).map(me => me.design.id)} never comes to rest`); }
  await w.play(3200);
  assert.deepEqual(w.errors, [], when);
  assert.deepEqual(kinds(w), [], `${when}: left behind`);
  for (const me of w.runtime.inspect.cast) if (me.anchor?.rest !== 'lean') assert.deepEqual(crooked(me), [], `${when}: ${me.design.id} stands straight`);
}
// (Picked up where it shows: halfway down onto the pillow that isn't the middle of its box.)
async function grab(w, id) {
  const [box] = [...clickBoxes(w.me(id).hit)].sort((a, b) => b.width * b.height - a.width * a.height), x = box.x + box.width / 2, y = box.y + box.height / 2;
  assert.ok(w.send({ type: 'down', pointerId: 1, x, y }), `nobody there: ${id}`);
  w.send({ type: 'move', pointerId: 1, x: x + 20, y: y - 60 });
  await w.play(400);
  assert.ok(w.me(id).held);
  w.send({ type: 'up', pointerId: 1 });
}
const CUTS = {
  'picked up': grab,
  'its window closed': async w => { w.screen.surfaces = []; },
  'something else to do': async (w, id) => { run(w, id); },
  'off the screen': async (w, id) => { w.runtime.setOnScreen(id, false); },
};

// Whether everybody in a bed lies where its place there is, whatever anybody's size, and all of them between its boards.
function inPlace(w, bed, when) {
  const { s } = bed, near = (a, b, what) => assert.ok(Math.abs(a - b) < 0.02 * s, `${when}: ${what}, ${a / s} and not ${b / s}`), taken = [];
  for (const q of bed.under) {
    const { who } = q, { half, k } = sizeOn(bed.by, who, bed.ledge, s);
    if (bed.given !== undefined) { assert.ok(Math.abs(who.x - bed.x) <= 1.01, `${when}: over the middle of it`); near(who.anchor.rest === 'sit' ? 0 : liftOf(who), bed.lift * s, 'lifted by it'); }
    else { near(who.x, bed.x + bed.xOf(q.c) * s, 'across it'); near(who.jump, q.up * s, 'as high as it is'); }
    assert.ok(Math.abs(q.half - half) < 0.01, `${when}: the blanket is as wide as who's under it (${k})`);
    assert.deepEqual([who.view, who.rot], ['front', 0], `${when}: ${who.design.id} looks to the front`);
    taken.push([q.c - half, q.c + half]);
  }
  taken.sort((a, b) => a[0] - b[0]);
  if (!bed.bare) for (const [k, [a, b]] of taken.entries()) assert.ok(a >= 0 && b <= bed.inside && (!k || a > taken[k - 1][1]), `${when}: side by side between the boards, ${JSON.stringify(taken)} of ${bed.inside}`);
}

// Who was given a bed: the blanket is over all of its legs and some of its body, and at least the upper half of that looks out.
function looksOut(bed, { body, legs }, when) {
  const [q] = bed.under, over = q.high - bed.lift - legs;
  if (bed.bare) { assert.ok(q.high - (q.who.anchor.rest === 'sit' ? 0 : legs) <= body / 2 + 0.01, `${when}: ${q.high} high on ${body} without a bed`); return; }
  assert.ok(bed.lift >= 1 && over > 0 && over <= Math.max(3, body / 2), `${when}: ${over} of ${body} under the blanket, ${bed.lift} up`);
}

test('alone: its bed stands, it sleeps in it until it is woken, and it takes it along', async () => {
  for (const way of [1, -1]) {
    const w = await stage({ [SKIN]: 200 });
    try {
      w.me(SKIN).face = way;
      const me = await w.choose(SKIN, 0.9, 0.9), ms = 700 + await w.until(() => me.sleeping, 12000);
      assert.ok(ms > 4000 && ms < 7500, `asleep after ${Math.round(ms)} ms`);
      const [bed] = beds(w);
      assert.ok(bed && bedOf(me) === bed && bed.size === 1 && bed.under[0].k === 1);
      inPlace(w, bed, `${way}`);
      await w.play(30000);
      assert.ok(me.sleeping && beds(w)[0] === bed && bed.redraw(w.now) !== 'active');
      me.wakeRequest = true;
      const packing = await w.until(() => bed.going, 5000);
      await w.until(() => !beds(w).length, 900);
      assert.ok(packing < 3000 && bed.going.to, 'into its pocket');
      await w.until(() => me.idle, 8000);
      await clean(w, `${way}`);
    } finally { await w.close(); }
  }
});

test('who is in a bed or gets into it looks to the front all the time, alone and with another one: nobody lies on their side', async () => {
  for (const friend of [null, 'clawd']) {
    const { w } = friend ? await shares({}, friend) : { w: await stage({ [SKIN]: 200 }) };
    try {
      const all = [SKIN, friend].filter(Boolean).map(id => w.me(id));
      if (!friend) await w.choose(SKIN, 0.9, 0.9);
      let seen = 0, bareAt = 0;
      const straight = () => { for (const bed of beds(w)) for (const { who, c, half } of bed.under) {
        seen++; assert.deepEqual([who.view, who.rot], ['front', 0], `${who.design.id} at ${w.now}`);
        if (!bed.going && bed.size === 1 && (bed.blanket.from > c + half || bed.blanket.to < c - half)) { bareAt++; assert.notEqual(who.pose.armL, 'none', `${who.design.id} at ${w.now}: without the blanket its arms show`); }
      } return all.every(me => me.sleeping); };
      await w.until(straight, 20000);
      for (const me of all) { me.wakeRequest = true; await w.until(() => { straight(); return !beds(w).length; }, 6000).catch(() => {}); }
      assert.ok(seen > 100 && (!all[1] || bareAt > 10), `${seen}, ${bareAt}`);
      await clean(w, `${all.length}`);
    } finally { await w.close(); }
  }
});

test('its first night is in its fort one time in three, then bed and fort take turns, and without room for a bed it is always the smallest fort', async () => {
  let forts = 0, n = 0;
  const w = await stage({ [SKIN]: 200 }), me = w.me(SKIN);
  const inFort = async () => {
    w.nap(SKIN);
    await w.until(() => kinds(w).some(k => k === 'playerbed' || k === 'cushionfort'), 6000);
    const fort = kinds(w).includes('cushionfort');
    run(w, SKIN);
    await w.play(400);
    return fort;
  };
  try {
    for (; n < 36; n++) { me.lastForms = null; if (await inFort()) forts++; }
    assert.ok(forts >= 5 && forts <= 20, `${forts} of ${n}`);
    for (let k = 0, last = await inFort(); k < 8; k++) { const now = await inFort(); assert.notEqual(now, last, `night ${k}`); last = now; }
    w.screen.surfaces = [{ id: 'window', kind: 'edge', x1: 762, x2: 838, y: 500 }];
    await w.play(50); w.place(SKIN, 'window', 800);
    w.nap(SKIN);
    await w.until(() => me.sleeping, 12000);
    assert.deepEqual(kinds(w), ['cushionfort']);
    await clean(w, 'no room');
  } finally { await w.close(); }
});

test('its armor comes off before it goes to bed', async () => {
  const w = await stage({ [SKIN]: 200 }), me = w.me(SKIN), { dress } = await import('../engine/abilities/playerarmor.js');
  try {
    w.runtime.commands.run(me, dress);
    await w.until(() => me.idle, 30000);
    assert.ok(me.over);
    w.nap(SKIN);
    await w.until(() => beds(w).length || kinds(w).includes('cushionfort'), 9000);
    assert.equal(me.over, null);
    await w.until(() => me.sleeping, 12000);
    await clean(w, 'in armor');
  } finally { await w.close(); }
});

test('alone, broken off at any moment by anything: nothing is left', async () => {
  for (const [name, cut] of Object.entries(CUTS)) for (const at of [900, 1700, 2600, 3500, 4400, 5600, 9000]) {
    const w = await stage({ [SKIN]: 200 });
    try {
      await w.choose(SKIN, 0.9, 0.9);
      await w.play(at - 700);
      await cut(w, SKIN);
      await w.play(500);
      assert.deepEqual(beds(w), [], `${name} after ${at} ms: the bed still stands`);
      await clean(w, `${name} after ${at} ms`);
    } finally { await w.close(); }
  }
});

// ---------- for two ----------
const FRIEND = 'clawd';
async function shares(more = {}, friend = FRIEND) {
  const w = await stage({ [SKIN]: 200, [friend]: 235 }, more), me = w.me(SKIN), o = w.me(friend);
  w.nap(SKIN);
  await w.play(300);
  const guest = guestFor(me);
  assert.equal(guest?.o, o);
  assert.ok(asks(me, guest, () => w.runtime.inspect.state.wakeUp(me)));
  return { w, me, o };
}

test('at bedtime, by itself: two go to bed in one, and each wakes by its own signal', async () => {
  const w = await live([SKIN, OTHER], { surfaces: [], floor: { x1: 400, x2: 900 }, start: start += 1e6, alive: true, seed: 'bedtime' }), me = w.me(SKIN), o = w.me(OTHER);
  try {
    let bed = null;
    for (let k = 0; k < 12 && !bed; k++) {                        // (not every night)
      await w.play(3000);
      w.send({ type: 'idle', ms: 50000 });
      await w.until(() => me.sleeping && o.sleeping, 90000);
      [bed] = beds(w).filter(b => b.sleepers);
      if (!bed) { w.touch(); w.send({ type: 'key' }); await w.until(() => !me.sleeping && !o.sleeping, 30000); }
    }
    assert.ok(bed && me.napping && o.napping && bedOf(me) === bed && bedOf(o) === bed, 'both in one bed, each in a nap of its own');
    await w.play(9000);
    const { l, r, t, b } = o.bbox;
    w.send({ type: 'down', pointerId: 1, x: (l + r) / 2, y: (t + b) / 2 }); w.send({ type: 'up', pointerId: 1, x: (l + r) / 2, y: (t + b) / 2 });
    await w.until(() => !o.sleeping, 3000);
    await w.play(6000);
    assert.ok(me.sleeping && me.napping && beds(w).includes(bed) && !bed.sleepers.has(o), 'a click wakes one, and the other sleeps on');
    w.touch(); w.send({ type: 'key' });
    await w.until(() => !me.sleeping, 3000);
    await w.play(6000);
    assert.deepEqual([beds(w).length, w.errors], [0, []]);
  } finally { await w.close(); }
});

test('somebody back at the computer while they are getting in: no bedtime, for either', async () => {
  for (const at of [1500, 4000, 6500, 8500]) {
    const { w, me, o } = await shares();
    try {
      await w.play(at);
      assert.ok(!me.sleeping && !o.sleeping, `${at} ms: not yet asleep`);
      w.send({ type: 'key' });
      await w.play(1500);
      assert.ok(!me.sleeping && !o.sleeping && !beds(w).length, `${at} ms: both up`);
      await clean(w, `a key after ${at} ms`);
    } finally { await w.close(); }
  }
  // Just asleep they sleep on for a moment, but it isn't lost.
  const { w, me, o } = await shares();
  try {
    await w.until(() => me.sleeping && o.sleeping, 20000);
    await w.play(300);
    w.send({ type: 'key' });
    await w.play(1500);
    assert.ok(me.sleeping && o.sleeping);
    await w.until(() => !me.sleeping && !o.sleeping, 4000);
    await clean(w, 'a key in the shortest sleep');
  } finally { await w.close(); }
});

test('three skins and one friend: each is asked once, and one that is asked asks nobody', async () => {
  for (const all of [[SKIN, OTHER, THIRD], [THIRD, OTHER, SKIN]]) {
    const w = await stage({ [all[0]]: 170, [all[1]]: 205, [all[2]]: 260, duck: 235 });
    try {
      const real = Math.random, who = [...all, 'duck'].map(w.me);
      w.nap(...all, 'duck');
      await w.play(700);
      Math.random = () => 0.4;                                    // (a guest whenever there's one, and otherwise no fort)
      await w.play(400);
      Math.random = real;
      const pairs = who.filter(booked).length;
      assert.ok(pairs === 2 || pairs === 4, `${pairs} are asked along`);
      await w.until(() => who.every(me => me.sleeping), 40000);
      const both = beds(w).filter(b => b.sleepers), inOne = both.flatMap(b => [...b.sleepers.keys()]);
      assert.ok(both.length >= 1 && new Set(inOne).size === inOne.length && inOne.length === pairs, `${inOne.map(me => me.design.id)}`);
      await clean(w, 'three skins');
    } finally { await w.close(); }
  }
});

test('shared: both sleep in it side by side, each until it is woken itself', async () => {
  for (const first of ['its owner', 'the other one']) {
    const { w, me, o } = await shares();
    try {
      const ms = await w.until(() => me.sleeping && o.sleeping, 20000), [bed] = beds(w);
      assert.ok(ms < 14000 && me.napping && o.napping && bedOf(me) === bed && bedOf(o) === bed, `${Math.round(ms)} ms`);
      inPlace(w, bed, 'side by side');
      await w.play(20000);
      assert.ok(me.sleeping && o.sleeping);
      const [a, b] = first === 'its owner' ? [me, o] : [o, me];
      a.wakeRequest = true;
      await w.until(() => a.idle, 8000);
      assert.ok(!a.sleeping && b.sleeping && beds(w)[0] === bed && Math.abs(a.x - b.x) > 8 * S, `${first} is up, and the bed stays for the one in it`);
      await w.play(4000);
      assert.ok(b.sleeping);
      b.wakeRequest = true;
      await w.until(() => b.idle, 8000);
      await clean(w, `${first} first`);
    } finally { await w.close(); }
  }
});

test('shared, broken off at any moment by anything that happens to either: nothing is left, and one that slept sleeps on', async () => {
  const all = Object.entries(CUTS);
  for (const [k, at] of [800, 2200, 3600, 4800, 5600, 6400, 7300, 8200, 9300, 10500, 12500, 16000].entries()) for (const j of [0, 1]) {
    const [name, cut] = all[(k + j * 2) % all.length], whom = (k + j) % 2 ? FRIEND : SKIN, when = `${whom}, ${name} after ${at} ms`;
    const { w, me, o } = await shares();
    try {
      await w.play(at);
      const other = whom === SKIN ? o : me, slept = me.sleeping && o.sleeping;
      await cut(w, whom);
      await w.play(1500);
      if (slept && name !== 'its window closed') assert.ok(other.sleeping && beds(w).length === 1 && bedOf(other) === beds(w)[0], `${when}: the other one sleeps on`);
      else assert.deepEqual(beds(w), [], `${when}: the bed still stands`);
      await clean(w, when);
    } finally { await w.close(); }
  }
});

test('who gets out never lands on somebody, nor beside the window or the screen', async () => {
  for (const [x1, x2, third] of [[620, 1500, null], [100, 1160, null], [-200, 1500, null], [100, 1500, 'duck'], [620, 1090, null]]) for (const both of [false, true]) for (const first of [0, 1]) {
    const when = `${[x1, x2, third, both, first]}`, at = Math.max(x1, 0) / S + (third ? 60 : 20), w = await stage({ [SKIN]: at, [FRIEND]: at + 33, ...(third && { [third]: 330 }) }, { surfaces: [{ id: 'window', kind: 'edge', x1, x2, y: 500 }] }), me = w.me(SKIN), o = w.me(FRIEND);
    try {
      w.nap(SKIN);
      await w.play(300);
      asks(me, guestFor(me), () => w.runtime.inspect.state.wakeUp(me));
      await w.until(() => me.sleeping && o.sleeping, 20000);
      const [bed] = beds(w), all = first ? [me, o] : [o, me];
      if (third) w.place(third, 'window', bed.x + (bed.r + 8) * S);
      for (const [k, who] of all.entries()) {
        who.wakeRequest = true;
        if (!both || k) await w.until(() => all.slice(0, k + 1).every(one => one.idle), 12000);
      }
      // (With no room for it on the window one goes somewhere else altogether, to lean on the screen's edge, say.)
      const spots = [...w.runtime.inspect.cast].filter(one => one.anchor.ledge.id === 'window').map(one => [one.x - one.shape.bw / 2 * S, one.x + one.shape.bw / 2 * S]).sort((a, b) => a[0] - b[0]);
      for (const [k, [l, r]] of spots.entries()) assert.ok(l >= Math.max(x1, 0) && r <= Math.min(x2, 1600) && (!k || l >= spots[k - 1][1]), `${when}: ${JSON.stringify(spots)}`);
      for (const one of w.runtime.inspect.cast) if (one.anchor.ledge.id !== 'window') assert.ok(one.x >= 0 && one.x <= 1600 && freeBeside(one)(one.x, one.x, one.y, one.s).length, `${when}: ${one.design.id} on ${one.anchor.ledge.id}, at ${one.x}`);
      await clean(w, when);
    } finally { await w.close(); }
  }
});

test('both woken at once get up, and nothing is left', async () => {
  const { w, me, o } = await shares();
  try {
    await w.until(() => me.sleeping && o.sleeping, 20000);
    await w.play(5000);
    me.wakeRequest = o.wakeRequest = true;
    await clean(w, 'both at once');
  } finally { await w.close(); }
});

test('who it shares with: near, not too big, on its feet, free or just going to sleep, and one bed for each', async () => {
  const w = await stage({ [SKIN]: 200, [OTHER]: 240, clawd: 175, ghost: 225 }), me = w.me(SKIN), at = async id => { for (const other of [OTHER, 'clawd', 'ghost']) w.place(other, 'window', (other === id ? 235 : 330) * S); await w.play(300); return guestFor(me)?.o.design.id; };
  try {
    assert.deepEqual([await at('clawd'), await at(OTHER), await at('ghost')], ['clawd', OTHER, undefined], 'one that floats needs no bed');
    await at('clawd');
    const o = w.me('clawd');
    o.sleeping = true; assert.equal(guestFor(me), null, 'nobody who sleeps already'); o.sleeping = false;
    o.idle = false; assert.equal(guestFor(me), null, 'nobody busy');
    o.napping = true; assert.equal(guestFor(me)?.o, o, 'but one on its way to bed'); o.napping = false; o.idle = true;
    for (const id of ['nap', 'bed']) { o.does = { [id]: false }; assert.equal(guestFor(me), null, `nobody whose switch for it is off: ${id}`); }
    o.does = {};
    pace.gatherings = 'never';
    try { assert.deepEqual([guestFor(me), sleeperFor(me)], [null, null]); } finally { pace.gatherings = 'normal'; }
  } finally { await w.close(); }
});

// ---------- giving one ----------
const GUEST = 'chrome';
// (Chromie has no bed. Clawd has: there it's a night it doesn't get that out.)
async function gives({ friend = 'chrome', on = 'floor', ...more } = {}) {
  const w = await stage({ [SKIN]: 200, [friend]: 232 }, { on, ...more }), me = w.me(SKIN), o = w.me(friend);
  w.nap(SKIN, friend);
  if (friend === 'clawd') { const real = Math.random; await w.play(700); Math.random = () => 0.9; await w.play(400); Math.random = real; }
  return { w, me, o };
}

test('given: whoever sleeps on the bare ground has a bed, sleeps on in it, and it is gone when that one wakes', async () => {
  for (const friend of ['clawd', 'chrome']) {
    const { w, me, o } = await gives({ friend });
    try {
      let before = null;
      await w.until(() => o.sleeping, 9000);
      const is = () => JSON.stringify([o.gen, o.jump, o.x, o.y, o.anchor.dx, o.anchor.rest, o.pose.legs, o.outfit.head]);
      await w.play(100);
      before = is();
      const ms = await w.until(() => { assert.ok(o.sleeping && is() === before, `${friend} sleeps on untouched`); return me.sleeping; }, 30000);
      assert.ok(ms < 22000, `${friend}: ${Math.round(ms)} ms`);
      const mine = bedOf(me), its = bedOf(o);
      assert.ok(mine && its && mine !== its && beds(w).length === 2 && its.given && !its.bare && liftOf(o) > 0, friend);
      inPlace(w, mine, friend); inPlace(w, its, friend);
      // Who gave it gets up and leaves: it stays.
      me.wakeRequest = true;
      await w.until(() => me.idle, 20000);
      w.runtime.setOnScreen(SKIN, false);
      await w.play(3000);
      assert.ok(o.sleeping && bedOf(o) === its && liftOf(o) > 0, 'it is a present');
      o.wakeRequest = true;
      await w.until(() => o.idle, 20000);
      assert.ok(!liftOf(o) && !bedOf(o), `${friend}: up, and its bed gone`);
      await clean(w, friend);
    } finally { await w.close(); }
  }
});

test('given, broken off at any moment by anything that happens to either: nothing is left', async () => {
  const all = Object.entries(CUTS);
  for (const [k, at] of [2000, 3500, 4600, 5600, 6600, 7600, 8600, 9600, 10600, 11600, 13000, 18000].entries()) for (const j of [0, 1]) {
    const [name, cut] = all[(k + j * 2) % all.length], whom = (k + j) % 2 ? GUEST : SKIN, when = `${whom}, ${name} after ${at} ms`;
    const { w, o } = await gives({ on: name === 'its window closed' ? 'window' : 'floor' });
    try {
      await w.play(at);
      const given = bedOf(o)?.given;
      await cut(w, whom);
      await w.play(600);
      assert.ok(!bedOf(w.me(whom)), `${when}: its bed still stands`);
      assert.ok(name === 'its window closed' || whom === GUEST || !!bedOf(o) === !!given, `${when}: ${given ? 'a present stays' : 'an unfinished one goes'}`);
      if (!bedOf(o)) assert.equal(liftOf(o), 0, when);
      await clean(w, when);
    } finally { await w.close(); }
  }
});

test('it is not finished when its sleeper wakes or the window moves meanwhile, and the skin goes to bed itself', async () => {
  for (const how of ['wakes', 'moves']) {
    const { w, me, o } = await gives({ on: 'window' });
    try {
      await w.until(() => bedOf(o), 20000);
      await w.play(700);
      if (how === 'wakes') o.wakeRequest = true; else w.screen.surfaces = [{ ...w.screen.surfaces[0], y: 520 }];
      await w.until(() => !bedOf(o), 16000);
      assert.equal(liftOf(o), 0);
      await w.until(() => me.sleeping, 15000);
      assert.ok(!bedOf(o) && bedOf(me), how);
      await clean(w, `${how} meanwhile`);
    } finally { await w.close(); }
  }
});

test('on a window\'s edge, with its legs over it, a sleeper gets a pillow and a blanket', async () => {
  const { w, me, o } = await gives({ on: 'window' });
  try {
    await w.until(() => bedOf(o)?.given, 30000);
    const bed = bedOf(o);
    assert.deepEqual([o.anchor.rest, bed.bare, bed.pillows.length, bed.under[0].k, liftOf(o)], ['sit', true, 1, 1, 0]);
    await w.until(() => me.sleeping, 12000);
    await clean(w, 'on the edge');
  } finally { await w.close(); }
});

// ---------- of any size, on any ground ----------
const sized = (w, sizes) => { for (const [id, size] of Object.entries(sizes)) w.runtime.setCompanion(id, { size }); };
const SIZES = [[0, 0], [2, 0], [0, 2], [-2, 0], [0, -2], [2, -2], [-2, 2], [-1, 1]];
test('a skin of any size and a friend of any size: each has its place, also when a size is changed while they sleep', async () => {
  for (const friend of [FRIEND, 'chrome', OTHER]) for (const [mine, its] of SIZES) {
    const when = `${friend}, ${mine} and ${its}`, w = await stage({ [SKIN]: 200, [friend]: 240 }), me = w.me(SKIN), o = w.me(friend);
    try {
      sized(w, { [SKIN]: mine, [friend]: its });
      await w.play(100);
      w.nap(SKIN);
      await w.play(300);
      const guest = guestFor(me);
      if (!guest) { assert.ok(sizeOn(me, o, me.anchor.ledge).k > 1.3, `${when}: only one too big for it is left out`); continue; }
      asks(me, guest, () => w.runtime.inspect.state.wakeUp(me));
      await w.until(() => me.sleeping && o.sleeping, 20000);
      const [bed] = beds(w);
      inPlace(w, bed, when);
      sized(w, { [SKIN]: 0, [friend]: 0 });
      await w.play(300);
      near2(w, bed, when);
      inPlace(w, bed, `${when}, then as big as ever`);
      me.wakeRequest = true;
      await w.until(() => me.idle, 13000);
      assert.ok(o.sleeping, when);
      o.wakeRequest = true;
      await w.until(() => o.idle, 13000);
      await clean(w, when);
    } finally { await w.close(); }
  }
});
test('who made a shared bed is made bigger or smaller while both sleep: it is as wide as the two need it then, and they sleep on beside each other', async () => {
  for (const friend of [FRIEND, OTHER]) for (const [from, to] of [[2, -2], [2, 0], [0, -2], [0, 2], [-2, 2]]) {
    const when = `${friend}, both ${from}, then its maker ${to}`, w = await stage({ [SKIN]: 200, [friend]: from < 0 ? 215 : 240 }), me = w.me(SKIN), o = w.me(friend);
    try {
      sized(w, { [SKIN]: from, [friend]: from });
      await w.play(100);
      w.nap(SKIN);
      await w.play(300);
      asks(me, guestFor(me), () => w.runtime.inspect.state.wakeUp(me));
      await w.until(() => me.sleeping && o.sleeping, 20000);
      const [bed] = beds(w);
      sized(w, { [SKIN]: to });
      await w.play(300);
      inPlace(w, bed, when);
      assert.ok(me.sleeping && o.sleeping && Math.abs(me.x - o.x) >= (me.shapes.normal.bw * me.s + o.shapes.normal.bw * o.s) / 2, `${when}: ${Math.abs(me.x - o.x)} px from one middle to the other`);
      await clean(w, when);
    } finally { await w.close(); }
  }
});
// (Of another size meanwhile they're still where their places are, and as high.)
function near2(w, bed, when) { for (const q of bed.under) { const { s } = bed; assert.ok(Math.abs(q.who.x - bed.x - bed.xOf(q.c) * s) < 0.02 * s && Math.abs(q.who.jump - q.up * s) < 0.02 * s, `${when}: another size, the same place`); } }

test('given to somebody of any size, by a skin of any size', async () => {
  for (const [mine, its] of SIZES) {
    const when = `${mine} and ${its}`, w = await stage({ [SKIN]: 190, [GUEST]: mine < 0 ? 215 : 235 }, { on: 'floor' }), me = w.me(SKIN), o = w.me(GUEST);
    try {
      sized(w, { [SKIN]: mine, [GUEST]: its });
      await w.play(100);
      w.nap(SKIN, GUEST);
      await w.until(() => me.sleeping, 40000);
      const bed = bedOf(o);
      assert.ok(bed?.given && o.sleeping, when);
      inPlace(w, bed, when);
      looksOut(bed, sizeOn(me, o, bed.ledge), when);
      sized(w, { [SKIN]: 0, [GUEST]: 0 });
      await w.play(300);
      assert.ok(o.sleeping && bedOf(o) === bed, when);
      inPlace(w, bed, `${when}, and then another size`);
      await clean(w, when);
    } finally { await w.close(); }
  }
});

// ---------- when it goes wrong halfway ----------
// Both asleep in one bed.
async function bothAsleep(more, friend) {
  const all = await shares(more, friend);
  await all.w.until(() => all.me.sleeping && all.o.sleeping, 20000);
  return { ...all, bed: beds(all.w)[0] };
}

test('whoever has left a shared bed has none any more: its next night is its own, while the other one sleeps on in there', async () => {
  for (const first of [0, 1]) {
    const { w, me, o, bed } = await bothAsleep({}, OTHER), [up, stays] = first ? [o, me] : [me, o];
    try {
      up.wakeRequest = true;
      await w.until(() => up.idle, 13000);
      w.place(up.design.id, 'window', 300 * S);
      const real = Math.random;
      Math.random = () => 0.3;                                        // (nobody to share with: then it's its fort)
      w.nap(up.design.id);
      await w.until(() => kinds(w).includes('cushionfort'), 9000);
      Math.random = real;
      await w.until(() => up.sleeping, 14000);
      up.wakeRequest = true;
      await w.until(() => !up.sleeping, 16000);
      await w.until(() => up.idle || !w.runtime.inspect.cast.includes(up), 20000);
      assert.deepEqual([w.errors, w.runtime.inspect.cast.includes(up)], [[], true], `${up.design.id} gets up there`);
      assert.ok(stays.sleeping && bedOf(stays) === bed);
      await clean(w, up.design.id);
    } finally { await w.close(); }
  }
});

test('the last one in a shared bed is taken away while it gets up: the bed goes with it', async () => {
  for (const [name, cut] of Object.entries(CUTS)) for (const at of [60, 300, 700, 1000, 1300, 1600, 2000]) {
    const { w, me, o } = await bothAsleep(), when = `${name} after ${at} ms`;
    try {
      o.wakeRequest = true;
      await w.until(() => o.idle, 13000);
      me.wakeRequest = true;
      await w.until(() => !me.sleeping, 5000);
      await w.play(at);
      await cut(w, SKIN);
      await w.play(800);
      assert.deepEqual(beds(w), [], `${when}: the bed still stands`);
      await clean(w, when);
    } finally { await w.close(); }
  }
});

test('the bed goes while somebody lies down in it or gets up from it: that ends there, and it stands on its ground', async () => {
  const goes = async (w, me, ready, at, when) => {
    try {
      await w.until(ready, 20000);
      await w.play(at);
      const [bed] = beds(w);
      assert.ok(bed && !bed.going, `${when}: its bed is there`);
      bed.breaks();
      await w.play(32);
      for (let t = 0; t < 1200; t += 16) { assert.deepEqual([me.rot, me.jump], [0, 0], `${when}: ${t} ms later`); await w.play(16); }
      await clean(w, when);
    } finally { await w.close(); }
  };
  for (const at of [0, 250, 500, 900, 1200, 1600, 2200]) {
    const w = await stage({ [SKIN]: 200 });
    await goes(w, await w.choose(SKIN, 0.9, 0.9), () => beds(w)[0]?.size === 1, at, `lies down, ${at} ms`);
  }
  for (const at of [100, 300, 480, 600, 700, 850, 1000]) {
    const w = await stage({ [SKIN]: 200 }), me = await w.choose(SKIN, 0.9, 0.9);
    await w.until(() => me.sleeping, 12000);
    me.wakeRequest = true;
    await goes(w, me, () => !me.sleeping, at, `gets up, ${at} ms`);
  }
  for (const [first, at] of [[0, 100], [0, 400], [0, 700], [0, 1000], [1, 100], [1, 450]]) {
    const { w, me, o } = await bothAsleep(), up = first ? o : me;
    up.wakeRequest = true;
    await goes(w, up, () => !up.sleeping, at, `${up.design.id} is the first of two to get up, ${at} ms`);
  }
});

test('the bed goes while two get into it: it is over for both, and they stand there', async () => {
  for (const at of [3000, 4400, 5200, 6000, 6800, 7600, 8800, 10000]) {
    const { w, me, o } = await shares(), when = `after ${at} ms`;
    try {
      await w.play(at);
      assert.ok(beds(w).length && !o.sleeping, when);
      beds(w)[0].breaks();
      await w.play(400);                                              // (whoever was up in it drops down)
      for (const who of [me, o]) assert.deepEqual([who.rot, who.jump, who.sleeping], [0, 0, false], `${when}: ${who.design.id}`);
      assert.deepEqual(kinds(w), [], when);
      await clean(w, when);
    } finally { await w.close(); }
  }
});

test('the bed somebody is left with stays as big as it is, wherever who made it goes, and whatever size that one is', async () => {
  const SMALL = { id: 'line', kind: 'edge', scale: 2, x1: 100, x2: 1500, y: 300 }, wide = bed => { const { l, r } = bed.takes(); return r - l; };
  const stories = {
    given: async () => { const all = await gives(); await all.w.until(() => all.me.sleeping, 30000); return { ...all, bed: bedOf(all.o), high: () => liftOf(all.o) }; },
    shared: async () => { const all = await bothAsleep(); return { ...all, high: () => all.o.jump }; },
  };
  for (const [story, starts] of Object.entries(stories)) for (const how of ['on a line of small text', 'made bigger']) {
    const { w, me, o, bed, high } = await starts(), when = `${story}, ${how}`;
    try {
      me.wakeRequest = true;
      await w.until(() => me.idle, 20000);
      await w.play(400);
      const before = [wide(bed), high(), o.x];
      assert.ok(o.sleeping && high() > 0, when);
      if (how === 'made bigger') sized(w, { [SKIN]: 2 });
      else { w.screen.surfaces = [...w.screen.surfaces, SMALL]; await w.play(50); w.place(SKIN, 'line', 300); }
      assert.notEqual(me.s, S, when);
      await w.play(500);
      assert.ok(o.sleeping && bedOf(o) === bed, when);
      assert.deepEqual([wide(bed), high(), o.x], before, when);
      await clean(w, when);
    } finally { await w.close(); }
  }
});

test('who sleeps in a bed it was given is made bigger or smaller: it lies on it between the boards, or has a pillow and a blanket', async () => {
  for (const [from, to] of [[0, 2], [0, 1], [0, -1], [0, -2], [-2, 2], [2, -2]]) for (const on of ['floor', 'window']) {
    const when = `${from}, then ${to}, on the ${on}`, { w, me, o } = await gives({ on });
    try {
      sized(w, { [GUEST]: from });
      await w.until(() => me.sleeping, 40000);
      const bed = bedOf(o), half = () => o.shapes.normal.bw / 2 * o.s, { inside } = bed;
      assert.ok(bed?.given && bed.bare === (on === 'window'), when);
      sized(w, { [GUEST]: to });
      await w.play(100);
      const [{ half: under }] = bed.under;
      assert.ok(o.sleeping && bedOf(o) === bed && Math.abs(under * S - half()) < 0.01, `${when}: a blanket for ${under * S} to either side, and it is ${half()}`);
      assert.equal(bed.bare, on === 'window' || 2 * half() > inside * S, `${when}: a frame round it where it fits in`);
      looksOut(bed, sizeOn(me, o, bed.ledge, bed.s), when);
      if (bed.bare) assert.equal(liftOf(o), 0, `${when}: on the ground`);
      inPlace(w, bed, when);
      await clean(w, when);
    } finally { await w.close(); }
  }
});

test('nobody hops out of a shared bed into another one beside it: over the other side, or up where it is', async () => {
  for (const both of [false, true]) for (const first of [0, 1]) {
    const w = await stage({ [SKIN]: 200, [FRIEND]: 235, [OTHER]: 330 }), me = w.me(SKIN), o = w.me(FRIEND), when = `${first ? 'the other one' : 'its owner'} first, ${both ? 'a bed on either side' : 'one beside its own'}`;
    try {
      w.nap(SKIN);
      await w.play(300);
      asks(me, guestFor(me), () => w.runtime.inspect.state.wakeUp(me));
      await w.until(() => me.sleeping && o.sleeping, 20000);
      const [bed] = beds(w), up = first ? o : me, own = Math.sign(up.x - bed.middle().x), { l, r } = bed.takes(), others = [];
      for (const d of both ? [own, -own] : [own]) { const plan = bedOfOne(d), x = d > 0 ? r - (plan.l - 1) * S : l - (plan.r + 1) * S; others.push(makeBed(w.me(OTHER), { ledge: bed.ledge, x }, plan)); others.at(-1).stands(); }
      up.wakeRequest = true;
      await w.until(() => up.idle, 13000);
      const half = up.shapes.normal.bw / 2 * up.s, at = [up.x - half, up.x + half];
      for (const other of others) { const box = other.takes(); assert.ok(at[1] <= box.l || at[0] >= box.r, `${when}: at ${at}, and the other bed from ${box.l} to ${box.r}`); }
      if (!both) assert.ok(at[1] <= l || at[0] >= r, `${when}: beside its own`);
      for (const other of others) other.breaks();
      await clean(w, when);
    } finally { await w.close(); }
  }
});

test('with little room over it, it jumps lower: all of it stays below that, and with more room it jumps as ever', async () => {
  for (const [room, least, most] of [[92, 88, 92], [100, 96, 100], [undefined, 106, 112]]) {
    const w = await stage({ [SKIN]: 200 }, { surfaces: [{ id: 'window', kind: 'edge', x1: 100, x2: 1500, y: 500, ...(room && { room }) }] });
    try {
      const me = await w.choose(SKIN, 0.9, 0.9);
      let high = 0;
      const looks = () => { if (beds(w).length) high = Math.max(high, ...clickBoxes(me.hit).map(q => 500 - q.y)); return false; };
      await w.until(() => looks() || me.sleeping, 12000);
      assert.ok(beds(w).length && high >= least && high <= most, `${room} px over it, and it goes ${high} high as it goes to bed`);
      high = 0;
      me.wakeRequest = true;
      await w.until(() => looks() || (!me.sleeping && !beds(w).length), 20000);
      assert.ok(high < most + 0.5, `${room} px over it, and it goes ${high} high as it gets up`);
      await clean(w, `${room}`);
    } finally { await w.close(); }
  }
});

test('a tall guest hops in only where it has room for that, with its legs', async () => {
  let none = 0, some = 0;
  for (let room = 84; room <= 132; room += 6) {
    const w = await stage({ [SKIN]: 200, pinocchio: 232 }, { surfaces: [{ id: 'window', kind: 'edge', x1: 100, x2: 1500, y: 500, room }] }), me = w.me(SKIN), o = w.me('pinocchio');
    try {
      w.nap(SKIN);
      await w.play(300);
      const guest = guestFor(me);
      if (!guest) { none++; continue; }
      some++;
      asks(me, guest, () => w.runtime.inspect.state.wakeUp(me));
      let high = 0;
      await w.until(() => { if (beds(w).length) high = Math.max(high, o.jump + (o.shape.bh + o.shape.leg) * o.s); return me.sleeping && o.sleeping; }, 20000);
      assert.ok(high <= room + 0.5, `${room} px over it, and it goes ${high} high (without its hat)`);
    } finally { await w.close(); }
  }
  assert.ok(none && some, `${none} without room, ${some} with it`);
});

test('at the edges of the screen all of the bed is on it, or there is none', async () => {
  for (const x of [6, 14, 30, 380, 390, 396]) for (const on of ['window', 'floor']) {
    const w = await stage({ [SKIN]: x }, { on, surfaces: [{ id: 'window', kind: 'edge', x1: -300, x2: 1900, y: 500 }] });
    try {
      const me = await w.choose(SKIN, 0.9, 0.9);
      await w.until(() => me.sleeping, 14000);
      const [bed] = beds(w);
      if (bed) { assert.ok(bed.x + bed.l * S >= 0 && bed.x + bed.r * S <= 1600, `${on} ${x}: ${bed.x / S}`); inPlace(w, bed, `${on} ${x}`); } else assert.ok(kinds(w).includes('cushionfort'), `${on} ${x}`);
      await clean(w, `${on} ${x}`);
    } finally { await w.close(); }
  }
});

// What a window does while somebody sleeps on it, in each of the three stories.
const WINDOWS = {
  'moves': q => ({ ...q, x1: q.x1 + 60, x2: q.x2 + 60, y: q.y - 30 }),
  'ends before the bed': q => ({ ...q, x2: q.x1 + 40 }),
  'ends in the middle of it': (q, bed) => ({ ...q, x2: bed.x + 4 }),
  'ends just before its middle': (q, bed) => ({ ...q, x2: bed.x - 4 }),
  'begins in the middle of it': (q, bed) => ({ ...q, x1: bed.x + 4 }),
  'ends where its last board stands': (q, bed) => ({ ...q, x2: bed.x + (bed.r - 2) * S }),
  'begins where its first board stands': (q, bed) => ({ ...q, x1: bed.x + (bed.l + 2) * S }),
  'closes': () => null,
};
test('their window moves, gets narrower or closes while they sleep: they lie in their bed on it, or are up without one', async () => {
  const stories = {
    alone: async () => { const w = await stage({ [SKIN]: 200 }); await w.choose(SKIN, 0.9, 0.9); return { w, all: [w.me(SKIN)] }; },
    shared: async () => { const { w, me, o } = await shares(); return { w, all: [me, o] }; },
    given: async () => { const { w, me, o } = await gives({ on: 'window' }); return { w, all: [me, o] }; },
  };
  for (const [story, starts] of Object.entries(stories)) for (const [name, change] of Object.entries(WINDOWS)) {
    const when = `${story}, ${name}`, { w, all } = await starts();
    try {
      await w.until(() => all.every(me => me.sleeping), 40000);
      await w.play(600);
      const bed = bedOf(all[0]), next = change(w.screen.surfaces[0], bed);
      w.screen.surfaces = next ? [next] : [];
      await w.play(2500);
      for (const me of all) if (me.sleeping && bedOf(me)) inPlace(w, bedOf(me), when);
      if (name === 'moves') assert.ok(all.every(me => me.sleeping), `${when}: they sleep on`);
      for (const b of beds(w)) assert.ok([...all].some(me => bedOf(me) === b && me.napping), `${when}: an empty bed`);
      for (const b of beds(w)) if (!b.bare) assert.ok(b.x + b.l * S >= next.x1 - S && b.x + b.r * S <= next.x2 + S, `${when}: all of a bed is on the window`);
      await clean(w, when);
    } finally { await w.close(); }
  }
});

test('its bed is gone from under it: it is up', async () => {
  const w = await stage({ [SKIN]: 200 });
  try {
    const me = await w.choose(SKIN, 0.9, 0.9);
    await w.until(() => me.sleeping, 12000);
    await w.play(1000);
    beds(w)[0].breaks();
    await w.play(50);
    assert.deepEqual([me.rot, me.jump, me.view], [0, 0, 'front'], 'on its feet');
    await w.until(() => me.idle, 16000);                          // (a nap has its shortest time)
    await clean(w, 'without its bed');
  } finally { await w.close(); }
});

test('asked for a nap (Show me): its bed alone, asked again its fort, or the smallest one where there is no room, whoever is near, and it wakes by itself', async () => {
  for (const [seed, friend] of [['a', 'chrome'], ['b', 'clawd'], ['c', OTHER], ['narrow', null]]) {
    const w = await stage(friend ? { [SKIN]: 200, [friend]: 232 } : { [SKIN]: 200 }, { seed, on: 'floor', ...(!friend && { floor: { x1: 762, x2: 838 } }) }), me = w.me(SKIN), o = friend && w.me(friend);
    try {
      if (friend) w.nap(friend); else await w.play(300);
      await w.play(1500);
      for (const kind of [friend ? 'playerbed' : 'cushionfort', 'cushionfort']) {
        const gen = o?.gen, seen = new Set();
        let done = null, slept = 0;
        const t0 = w.now;
        w.runtime.showMe.play(SKIN, 'nap').then(answer => { done = answer; });
        await w.until(() => { if (me.sleeping) slept ||= w.now - t0; for (const p of w.runtime.inspect.props) if (p.by === me || p.me === me) seen.add(p.kind); return done; }, 60000);
        assert.ok(done.played && slept && slept < 11000, `${seed}: ${JSON.stringify(done)}, asleep after ${slept} ms`);
        assert.deepEqual([...seen].filter(k => /bed|fort/.test(k)), [kind], seed);
        if (friend) assert.ok(o.gen === gen && !liftOf(o) && !(friend !== OTHER && bedOf(o)), 'nobody else has a part in it');
        await w.until(() => me.idle, 20000);
      }
      await clean(w, `asked, ${seed}`);
    } finally { await w.close(); }
  }
});

test('its switch for beds, off: it sleeps sitting, with its cap on, and nobody shares with it or gives it one', async () => {
  const w = await stage({ [SKIN]: 200, [OTHER]: 235, chrome: 170 }), me = w.me(SKIN), other = w.me(OTHER);
  try {
    assert.ok(possible(me.design, 'bed') && can(me, 'bed') && !possible(me.design, 'playerbed'), 'it has that switch, on at first, and none for its old bed');
    w.runtime.setCompanion(SKIN, { does: { bed: false } });
    assert.equal(can(me, 'bed'), false);
    w.nap(SKIN);
    await w.until(() => me.sleeping, 12000);
    assert.deepEqual([kinds(w), me.outfit.head, me.anchor.rest], [[], 'nightcap', 'sit']);
    w.nap(OTHER);
    await w.play(400);
    assert.ok(guestFor(other)?.o !== me && sleeperFor(other) !== me);
    await w.until(() => other.sleeping, 40000);
    assert.equal(bedOf(me), null);
    await clean(w, 'without beds');
  } finally { await w.close(); }
});

test('a switch for its old bed, saved before it was its sleep, does not keep it from sleeping', async () => {
  const w = await stage({ [SKIN]: 200 }), me = w.me(SKIN);
  try {
    w.runtime.setCompanion(SKIN, { does: { playerbed: false } });
    assert.ok(can(me, 'bed'));
    w.nap(SKIN);
    await w.until(() => me.sleeping, 16000);
    assert.ok(kinds(w).length);
    await clean(w, 'an old switch');
  } finally { await w.close(); }
});
