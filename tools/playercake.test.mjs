// The player skins' cake: shared with one friend, or had alone; and nothing of it is left when somebody is taken away in the middle.
import test from 'node:test';
import assert from 'node:assert/strict';
import { designs, live, WINDOW } from './lib/live.mjs';
import { testDesign } from './skin/test-design.mjs';

for (const key of ['gardener', 'courier']) designs[`skin-${key}`] = testDesign(key);
const { props } = await import('../engine/stage.js');
const { baseOf } = await import('../engine/travel.js');
const { tick } = await import('../engine/core.js');
const { free } = await import('../engine/abilities/company.js');
const cakeOn = () => [...props].find(p => p.kind === 'playercake');
const ME = 'skin-gardener', OTHER = 'skin-courier';
let start = 1e6;                                       // (the cake's own clock goes on from one world to the next)

// Until all of them have come on screen and stand where they were put, free for whatever comes.
async function ready(world) { await world.until(() => world.runtime.inspect.cast.every(o => o.idle && !o.moving), 5000); }

// It has a cake, with these on screen at these places (its window's x). `watch(cake, world)` is asked in every frame. Then `after`, and all is over.
async function cakeTime(friends, { watch = () => {}, size = 4, seed = 'cake', surfaces = [WINDOW], at = 500 } = {}) {
  start += 1e6;
  const world = await live([ME, ...Object.keys(friends)], { surfaces, size, seed, start });
  world.place(ME, 'window', at);
  for (const [id, [surface, x]] of Object.entries(friends)) world.place(id, surface, x);
  await ready(world);
  world.shown = world.runtime.showMe.run(ME, 'playercake');
  world.seen = { cakes: 0, most: 0, gone: 0 };
  world.watched = async (until, most = 40000) => {
    const from = world.now;
    while (!until()) {
      if (world.now - from > most) throw new Error(`Still at it after ${most} ms`);
      await world.frame();
      const cake = cakeOn();
      if (cake) { world.seen.cakes++; world.seen.gone = Math.max(world.seen.gone, cake.gone); world.seen.most = Math.max(world.seen.most, cake.slices.size); }
      watch(cake, world);
    }
  };
  return world;
}
const busy = (world, id) => { world.runtime.commands.run(world.me(id), async g => { for (let k = 0; k < 20; k++) await tick(g); }); return () => {}; };
const calm = o => !o.moving && !o.pose.grip && o.view === 'front' && !o.rot && !o.jump && o.pose.legs === 'stand' && o.pose.armR === 'side' && o.pose.eyes === 'center' && !!o.anchor;
const quiet = (world, ids) => () => ids.every(id => calm(world.me(id)));

test('with a friend it is shared: one slice for itself, four for the friend, the last one in halves', async () => {
  const world = await cakeTime({ clawd: ['window', 800] });
  try {
    await world.until(() => cakeOn());
    const cake = cakeOn(), clawd = world.me('clawd'), home = clawd.x;
    let halves = 0, eaten = 0;
    const slices = new Set();
    await world.watched(() => { for (const q of cake.slices) slices.add(q); halves = Math.max(halves, [...cake.slices].filter(q => q.half).length); eaten = cake.gone; return !props.has(cake); });
    assert.equal(eaten, 6);
    assert.equal(slices.size, 7, 'its own, four for the friend and two halves');
    assert.equal(halves, 2);
    assert.ok(Math.abs(clawd.x - home) < 60, `it hardly had to move: ${clawd.x - home}`);
    await world.play(1500);
    assert.ok(quiet(world, [ME, 'clawd'])(), JSON.stringify([ME, 'clawd'].map(id => world.me(id).pose)));
    assert.deepEqual(world.errors, []);
  } finally { await world.close(); }
});

test('with nobody there it has one slice and packs up the rest', async () => {
  const world = await cakeTime({});
  try {
    await world.until(() => cakeOn());
    await world.watched(() => !cakeOn());
    assert.equal(world.seen.gone, 1);
    assert.equal(world.seen.most, 1);
    await world.play(1500);
    assert.ok(calm(world.me(ME)));
    assert.deepEqual(world.errors, []);
  } finally { await world.close(); }
});

test('it goes to a friend on another window or on the floor', async () => {
  for (const place of [['floor', 900], ['other', 900]]) {
    const world = await cakeTime({ clawd: place }, { surfaces: [WINDOW, { id: 'other', kind: 'edge', x1: 600, x2: 1300, y: 700 }] });
    try {
      await world.until(() => cakeOn());
      assert.equal(baseOf(world.me(ME).anchor).id, place[0], 'it went there');
      await world.watched(() => !cakeOn());
      assert.equal(world.seen.gone, 6, place[0]);
      await world.play(1500);
      assert.deepEqual(world.errors, []);
    } finally { await world.close(); }
  }
});

// Whoever is taken away, and when: nothing is left of the cake, and the others stand there as ever.
const CUTS = {
  'it is picked up': world => world.pickUp(ME),
  'the friend is picked up': world => world.pickUp('clawd'),
  'its window closes': world => { world.screen.surfaces = world.screen.surfaces.filter(s => s.id !== 'window'); return () => {}; },
  'it gets something else to do': world => busy(world, ME),
};
for (const [what, cut] of Object.entries(CUTS)) test(`cut short at any moment: ${what}`, async () => {
  for (const after of [300, 900, 1500, 2300, 3100, 4000, 4900, 5800, 6700, 7800, 9000, 10300, 11600, 12800, 13600]) {
    const world = await cakeTime({ clawd: ['window', 700] });
    try {
      await world.until(() => cakeOn() || world.now > start + 5000, 20000);
      await world.play(after);
      if (!cakeOn()) continue;                         // (it was over before that)
      const cake = cakeOn(), back = cut(world);
      await world.play(1200);
      assert.ok(!props.has(cake), `${what} at ${after}: the cake is still there`);
      back?.();
      await world.play(4000);
      assert.equal(cakeOn(), undefined);
      for (const id of [ME, 'clawd']) assert.ok(calm(world.me(id)), `${what} at ${after}: ${id} is left in ${JSON.stringify({ ...world.me(id).pose, rot: world.me(id).rot, jump: world.me(id).jump, view: world.me(id).view })}`);
      assert.deepEqual(world.errors, []);
    } finally { await world.close(); }
  }
});

// ---------- for everybody ----------
const { hooks } = await import('../engine/acts.js');
const { all, tableForAll } = await import('../engine/abilities/playercake.js');
const HOME = { clawd: ['window', 130], duck: ['window', 1400], chrome: ['up', 160], ghost: ['up', 420], cat: ['window', 1150] };
const TWO = [WINDOW, { id: 'up', kind: 'edge', x1: 100, x2: 520, y: 260 }];
// A cake for these; `meanwhile(world, everyone)` is asked in every frame, until everybody is free again.
async function party(homes = HOME, { meanwhile = () => {}, seed = 'all', bystanders = {} } = {}) {
  start += 1e6;
  const everyone = { ...homes, ...bystanders }, world = await live([ME, ...Object.keys(everyone)], { surfaces: TWO, seed, start });
  world.place(ME, 'window', 760);
  for (const [id, [surface, x]] of Object.entries(everyone)) world.place(id, surface, x);
  await ready(world);
  const me = world.me(ME), others = Object.keys(homes).map(id => world.me(id)), table = tableForAll(me, others);
  world.table = table;
  world.log = { slices: new Set(), eaten: new Set(), over: null, stray: 0 };
  let ends = false;
  assert.ok(hooks.playWith(me, table.guests.map(({ o }) => o), async tokens => { try { await all(tokens, table); } finally { ends = true; } }));
  world.go = async (most = 60000) => {
    const from = world.now;
    while (!ends) {
      if (world.now - from > most) throw new Error(`Still at it after ${most} ms`);
      await world.frame();
      const cake = cakeOn();
      for (const q of cake?.slices ?? []) world.log.slices.add(q);
      if (cake) world.log.gone = cake.gone, world.log.of = cake.of;
      await meanwhile(world, others);
    }
    world.log.took = world.now - from;
  };
  return world;
}

test('for everybody: up to five come from wherever they are, each has a slice and goes back', async () => {
  const world = await party();
  try {
    const { table } = world;
    assert.equal(table.guests.length, 5);
    const places = table.guests.map(({ o, dx }) => [dx, o.shapes.normal.bw * o.s / 2]).sort((a, b) => a[0] - b[0]);
    for (let k = 1; k < places.length; k++) assert.ok(places[k][0] - places[k - 1][0] >= places[k][1] + places[k - 1][1], 'they stand beside each other');
    await world.go();
    assert.equal(world.log.slices.size, 5, 'one slice for each');
    assert.equal(world.log.gone, 5); assert.equal(world.log.of, 5);
    assert.ok(world.log.took > 12000 && world.log.took < 30000, `took ${world.log.took}`);
    await world.play(2000);
    for (const id of Object.keys(HOME)) {
      const me = world.me(id), [surface, x] = HOME[id];
      assert.equal(baseOf(me.anchor).id, surface, `${id} is on ${baseOf(me.anchor).id}`);
      assert.ok(Math.abs(me.x - x) < 6 * me.s, `${id} is back: ${me.x} for ${x}`);
    }
    assert.ok(quiet(world, [ME, ...Object.keys(HOME)])());
    assert.equal(props.size, 0);
    assert.deepEqual(world.errors, []);
  } finally { await world.close(); }
});

test('whoever is back is free long before the others are', async () => {
  const freed = new Map();
  let began = 0;
  const world = await party(HOME, { meanwhile: (w, others) => {
    began ||= w.now;
    if (w.now - began > 3000) for (const o of others) if (!freed.has(o) && free(w.me('frog'), o)) freed.set(o, w.now);
  }, bystanders: { frog: ['up', 300] } });
  try {
    await world.go();
    assert.ok(freed.size >= 4, `${freed.size} were free before the end`);
    assert.ok(Math.max(...freed.values()) - Math.min(...freed.values()) > 1500, 'one after the other');
    assert.deepEqual(world.errors, []);
  } finally { await world.close(); }
});

test('two guests have a cake of two slices, and more than five are never asked', async () => {
  const world = await party({ clawd: ['window', 130], duck: ['window', 1400] });
  try { await world.go(); assert.equal(world.log.slices.size, 2); assert.deepEqual(world.errors, []); } finally { await world.close(); }
  const many = await party({ ...HOME, bit: ['window', 300], frog: ['window', 1000], fox: ['up', 300] });
  try { assert.equal(many.table.guests.length, 5); await many.go(); assert.equal(many.log.slices.size, 5); assert.deepEqual(many.errors, []); } finally { await many.close(); }
});

// Somebody leaves in the middle: the others go on, and never is there a slice for one who is gone.
for (const [what, cut] of Object.entries({
  'a guest is picked up': (world, id) => world.pickUp(id),
  'a guest gets something else to do': busy,
})) test(`for everybody, and ${what}`, async () => {
  for (const [k, after] of [400, 1400, 2600, 3800, 5000, 6400, 7800, 9400, 11000].entries()) {
    const id = Object.keys(HOME)[k % 5];
    let back = null, cutAt = Infinity, late = 0, gone = null;      // (gone: who really is: two can stand over each other)
    const world = await party(HOME, { meanwhile: w => {
      if (back) { if (w.now > cutAt + 100 && [...(cakeOn()?.slices ?? [])].some(q => q.eater === gone)) late++; return; }
      if (w.now <= cutAt || w.me(id).alpha < 0.9) return;
      const gens = new Map(w.runtime.inspect.cast.map(o => [o, o.gen]));
      back = cut(w, id); cutAt = w.now; gone = w.me(id);
      for (const [o, gen] of gens) if (o.gen !== gen) gone = o;
    } });
    cutAt = world.now + after;
    try {
      await world.go();
      assert.equal(late, 0, `${what} at ${after}: there is a slice for ${gone?.design.id}, who has left`);
      back?.();
      await world.play(6000);
      assert.equal(cakeOn(), undefined);
      assert.ok(world.log.slices.size <= world.log.of, `${world.log.slices.size} slices of ${world.log.of}`);
      for (const one of [ME, ...Object.keys(HOME)]) assert.ok(calm(world.me(one)), `${what} at ${after}: ${one} ${JSON.stringify(world.me(one).pose)}`);
      assert.equal(props.size, 0);
      assert.deepEqual(world.errors, []);
    } finally { await world.close(); }
  }
});

for (const [what, cut] of Object.entries({ 'its baker is picked up': CUTS['it is picked up'], 'the window closes': CUTS['its window closes'], 'its baker gets something else to do': CUTS['it gets something else to do'] })) test(`for everybody, and ${what}: it is over for all`, async () => {
  for (const after of [600, 2000, 4200, 6000, 8200, 10500, 12500]) {
    let ended = false;
    const world = await party();
    world.go().then(() => { ended = true; }, () => { ended = true; }); // (it plays along with the frames below)
    try {
      const from = world.now;
      while (world.now - from < after && !ended) await new Promise(r => setImmediate(r));
      const cake = cakeOn(), back = cut(world);
      while (!ended && world.now - from < after + 30000) await new Promise(r => setImmediate(r));
      if (cake) assert.ok(!props.has(cake), `${what} at ${after}: the cake is still there`);
      back();
      await world.play(8000);
      assert.equal(cakeOn(), undefined);
      for (const one of [ME, ...Object.keys(HOME)]) assert.ok(calm(world.me(one)), `${what} at ${after}: ${one} ${JSON.stringify(world.me(one).pose)}`);
      assert.deepEqual(world.errors, []);
    } finally { await world.close(); }
  }
});

test('for everybody, and a guest is switched off: it is over for all, and nothing is left', async () => {
  const world = await party();
  world.go().catch(() => {});
  try {
    await world.until(() => cakeOn()?.slices.size || world.now > start + 20000);
    await world.runtime.setOnScreen('clawd', false);
    await world.play(6000);
    assert.equal(cakeOn(), undefined);
    for (const one of [ME, 'duck', 'chrome', 'ghost', 'cat']) assert.ok(calm(world.me(one)), `${one} ${JSON.stringify(world.me(one).pose)}`);
    assert.equal(props.size, 0);
    assert.deepEqual(world.errors, []);
  } finally { await world.close(); }
});

test('a guest that was put somewhere else while it waited gets no slice, and none is lost for that', async () => {
  let moved = false, served = 0;
  const world = await party(HOME, { meanwhile: w => {
    const o = w.me('ghost'), cake = cakeOn(), here = world.table.guests.find(q => q.o === o).dx;
    if (!moved && !o.moving && baseOf(o.anchor ?? { ledge: {} }).id === 'window' && Math.abs(o.anchor.dx - here) < 5) { moved = true; o.anchor = { ...o.anchor, dx: here + 90 }; }
    if (moved && [...(cake?.slices ?? [])].some(q => q.eater === o)) served++;
  } });
  try {
    await world.go();
    assert.ok(moved, 'it was there');
    assert.equal(served, 0);
    assert.equal(world.log.of, 5);
    assert.equal(world.log.slices.size, 5, 'four guests, and one slice for the baker itself');
    await world.play(3000);
    assert.equal(props.size, 0);
    assert.deepEqual(world.errors, []);
  } finally { await world.close(); }
});

test('paused while a slice is on its way it goes on from there; destroyed, nothing is left', async () => {
  for (const what of ['pause', 'destroy']) {
    const world = await party();
    const going = world.go(200000);
    going.catch(() => {});
    await world.until(() => [...(cakeOn()?.slices ?? [])].some(q => q.eater && !q.bites));
    if (what === 'pause') {
      const cake = cakeOn(), q = [...cake.slices].find(one => one.eater), before = q.at(), { gone } = cake;
      world.runtime.pause();
      world.pass(60000);
      world.runtime.resume();
      await world.frame();
      assert.ok(props.has(cake) && cake.slices.has(q) && cake.gone === gone);
      assert.ok(Math.hypot(q.at().x - before.x, q.at().y - before.y) < 60, 'it goes on from where it was');
      await going;
      assert.equal(world.log.slices.size, 5);
      await world.play(2000);
      assert.equal(props.size, 0);
    }
    await world.close();
    assert.equal(props.size, 0, what);
    assert.equal(hooks.playWith, undefined); assert.equal(hooks.partOver, undefined);
    assert.deepEqual(world.errors, []);
  }
});

// A slice is somebody's from the first bite on.
for (const [what, cut] of Object.entries({
  'gets something else to do': w => busy(w, 'clawd'),
  'is put on the floor': w => { w.place('clawd', 'floor', 300); },
})) test(`a guest that ${what} before its first bite has had no slice: it is on the plate again, and nobody goes without`, async () => {
  for (const nth of [1, 2]) {                          // (the slice that is its own is the first one, or the last)
    let gone = null, after = 0, late = 0, own = 0;
    const world = await party({ clawd: ['window', nth === 1 ? 600 : 130], duck: ['window', nth === 1 ? 1400 : 1000] }, { meanwhile: w => {
      const cake = cakeOn(), slices = [...(cake?.slices ?? [])], its = slices.find(q => q.eater === w.me('clawd'));
      if (!gone && its && !its.bites) { gone = cake.gone; assert.equal(gone, nth, 'whose turn it is'); cut(w); return; }
      if (gone && ++after > 3 && its) late++;
      if (gone && after === 4) assert.equal(cake.gone, gone - 1, 'it is on the plate again');
      if (slices.some(q => !q.eater && q.bites)) own++;
    } });
    try {
      await world.go();
      assert.ok(gone, 'a slice was on its way to it');
      assert.equal(late, 0, 'and none follows it');
      assert.ok(own > 0, 'the baker has that one itself');
      assert.equal(world.log.slices.size, 3); assert.equal(world.log.gone, 2);
      await world.play(4000);
      assert.ok(quiet(world, [ME, 'clawd', 'duck'])());
      assert.equal(props.size, 0);
      assert.deepEqual(world.errors, []);
    } finally { await world.close(); }
  }
});

// The baker isn't there any more, though nothing else was given to it, or the plate has no room: that was it.
const LOST = {
  'its baker is put on the floor': world => world.place(ME, 'floor', 1300),
  'its baker is put somewhere else on the window': world => world.place(ME, 'window', 180),
  'the window gets too narrow for the plate': world => { const cake = cakeOn(); world.screen.surfaces = world.screen.surfaces.map(q => (q.id === 'window' ? { ...q, x2: Math.round(cake.at().x + 6 * cake.s) } : q)); },
};
for (const [what, lose] of Object.entries(LOST)) test(`the cake is over at once when ${what}`, async () => {
  for (const way of ['alone', 'two', 'all']) for (const after of [0, 1500, 3000, 6000]) {
    const world = way === 'all' ? await party() : await cakeTime(way === 'two' ? { clawd: ['window', 800] } : {});
    let ends = false;
    if (way === 'all') world.go().then(() => { ends = true; }, () => { ends = true; });
    // (Everybody's frames are the same ones: party's go() plays them.)
    const until = async cond => { const from = world.now; while (!cond() && world.now - from < 30000) await (way === 'all' && !ends ? new Promise(r => setImmediate(r)) : world.frame()); return cond(); };
    try {
      assert.ok(await until(() => cakeOn()?.size === 1 && !cakeOn().up && !world.me(ME).moving));
      const cake = cakeOn(), from = world.now;
      await until(() => world.now - from >= after);
      if (!props.has(cake) || cake.up) continue;       // (it was over before that)
      const others = way === 'two' ? ['clawd'] : way === 'all' ? Object.keys(HOME) : [];
      if (what.includes('narrow') && world.me(ME).x > cake.at().x) continue;
      const lost = world.now;
      lose(world);
      assert.ok(await until(() => !props.has(cake)));
      assert.ok(world.now - lost < 100, `${way}, ${after} ms on: the cake was there for another ${world.now - lost} ms`);
      if (way === 'all') await until(() => ends);
      assert.ok(world.now - lost < 1000, `${way}, ${after} ms on: it was over for everybody after ${world.now - lost} ms`);
      await world.play(6000);
      assert.equal(cakeOn(), undefined);
      for (const id of [ME, ...others]) assert.ok(calm(world.me(id)), `${way}, ${after} ms on: ${id} ${JSON.stringify(world.me(id).pose)}`);
      assert.deepEqual(world.errors, []);
    } finally { await world.close(); }
  }
});

// ---------- how often, and with whom ----------
const { default: cakeMove } = await import('../engine/abilities/playercake.js');
// Whether it goes to clawd now: by itself, or asked for it.
async function tries(world, { asked = false } = {}) {
  const me = world.me(ME), clawd = world.me('clawd'), gen = clawd.gen;
  world.runtime.commands.run(me, async g => { me.idle = !asked; await cakeMove.idle(g); });
  await world.play(1500);
  const shared = clawd.gen !== gen;
  await world.until(() => !cakeOn() && !me.moving && calm(me) && calm(clawd));
  await world.play(500);
  return shared;
}
test('by itself it shares at most every five minutes, however many skins there are; asked for, always, and that does not count', async () => {
  for (const [level, wait] of [['normal', 1], ['never', Infinity]]) {
    start += 1e6;
    const world = await live([ME, 'clawd'], { start, options: { gatherings: level } });
    try {
      world.place(ME, 'window', 500); world.place('clawd', 'window', 800);
      await ready(world);
      assert.equal(await tries(world, { asked: true }), true, 'asked for');
      assert.equal(await tries(world), wait === 1, `${level}: the first time by itself, in a new runtime`);
      assert.equal(await tries(world), false, 'soon after that');
      world.pass(4 * 60000);
      assert.equal(await tries(world), false, 'four minutes later');
      assert.equal(await tries(world, { asked: true }), true, 'asked for, all the same');
      world.pass(2 * 60000);
      assert.equal(await tries(world), wait === 1, `${level}: after more than five`);
      assert.deepEqual(world.errors, []);
    } finally { await world.close(); }
  }
});

// By itself, as in the middle of its life.
const starts = (world, id) => world.runtime.commands.run(world.me(id), async g => { g.me.idle = true; await cakeMove.idle(g); });
// How many it said yes to, of those that wanted to do something together.
function counts() {
  const { playWith } = hooks, seen = { yes: 0 };
  hooks.playWith = (...what) => { const goes = playWith(...what); if (goes) seen.yes++; return goes; };
  return seen;
}
test('two skins that get the idea in the same frame: only one of them shares; asked for, both do', async () => {
  for (const asked of [false, true]) {
    start += 1e6;
    const world = await live([ME, OTHER, 'clawd', 'duck'], { start });
    try {
      for (const [id, x] of [[ME, 300], ['clawd', 480], ['duck', 1120], [OTHER, 1300]]) world.place(id, 'window', x);
      await ready(world);
      const seen = counts();
      if (asked) for (const id of [ME, OTHER]) world.runtime.showMe.run(id, 'playercake'); else for (const id of [ME, OTHER]) starts(world, id);
      await world.play(6000);
      assert.equal(seen.yes, asked ? 2 : 1);
      await world.until(() => !cakeOn());
      assert.deepEqual(world.errors, []);
    } finally { await world.close(); }
  }
});

test('nobody got there: that does not count, and it may try again', async () => {
  start += 1e6;
  const world = await live([ME, 'clawd'], { start });
  try {
    world.place(ME, 'window', 500); world.place('clawd', 'window', 900);
    await ready(world);
    const seen = counts();
    starts(world, ME);
    await world.play(200);
    world.pickUp('clawd')();
    await world.play(5000);
    assert.equal(seen.yes, 1);
    await world.until(() => !cakeOn() && calm(world.me(ME)) && calm(world.me('clawd')) && world.me('clawd').idle);
    starts(world, ME);
    await world.play(1000);
    assert.equal(seen.yes, 2);
    assert.deepEqual(world.errors, []);
  } finally { await world.close(); }
});

test('a skin that has a cake of its own is not asked away from that', async () => {
  start += 1e6;
  const world = await live([ME, OTHER], { start });
  try {
    world.place(ME, 'window', 500); world.place(OTHER, 'window', 800);
    await ready(world);
    const me = world.me(ME), other = world.me(OTHER), seen = counts();
    other.idle = false;                                // (it has something to do, so that the first one eats alone)
    starts(world, ME);
    await world.until(() => cakeOn());
    other.idle = true;
    const { gen } = me, cake = cakeOn();
    starts(world, OTHER);
    await world.play(2000);
    assert.equal(seen.yes, 0);
    assert.equal(me.gen, gen, 'it goes on with its own');
    assert.ok(props.has(cake));
    await world.until(() => !cakeOn());
    assert.ok(cake.gone === 1);
    assert.deepEqual(world.errors, []);
  } finally { await world.close(); }
});

test('one of them needs too long to get there: no cake, and both go on with their lives', async () => {
  start += 1e6;
  const world = await live([ME, 'clawd'], { start, width: 9000, surfaces: [{ ...WINDOW, x2: 8800 }] });
  try {
    world.place(ME, 'window', 300); world.place('clawd', 'window', 8500);
    await ready(world);
    world.runtime.showMe.run(ME, 'playercake');
    let cakes = 0;
    for (let k = 0; k < 24000 / 16; k++) { await world.frame(); if (cakeOn()) cakes++; }
    assert.equal(cakes, 0);
    assert.ok(calm(world.me(ME)) && calm(world.me('clawd')));
    assert.deepEqual(world.errors, []);
  } finally { await world.close(); }
});

test('with too little room for everybody it shares with one', async () => {
  for (const [wide, most] of [[400, 2], [280, 1]]) {
    start += 1e6;
    const world = await live([ME, 'clawd', 'duck'], { start, surfaces: [{ ...WINDOW, x1: 600, x2: 600 + wide }] });
    try {
      world.place(ME, 'window', 560 + wide / 2); world.place('clawd', 'floor', 60); world.place('duck', 'floor', 200);
      await ready(world);
      assert.equal(tableForAll(world.me(ME), [world.me('clawd'), world.me('duck')])?.guests.length, most, `${wide} wide`);
      if (most > 1) continue;
      world.runtime.showMe.run(ME, 'playercake');
      await world.until(() => cakeOn()?.gone);
      assert.equal(cakeOn().of, 6, 'the cake for two');
      await world.until(() => !cakeOn());
      await world.play(2000);
      assert.equal(props.size, 0);
      assert.deepEqual(world.errors, []);
    } finally { await world.close(); }
  }
});

test('where there is no room for the cake it does nothing', async () => {
  const world = await cakeTime({}, { surfaces: [{ ...WINDOW, room: 60 }] });
  try {
    await world.play(3000);
    assert.equal(world.seen.cakes, 0);
    assert.equal(cakeOn(), undefined);
    assert.deepEqual(world.errors, []);
  } finally { await world.close(); }
});

test('a switch somebody saved for an own thing that is gone does no harm', async () => {
  const { applySettings } = await import('../engine/settings.js');
  start += 1e6;
  const world = await live([ME], { start, alive: true });
  try {
    applySettings(world.me(ME), { does: { playerkitchen: true, playercake: false } });
    assert.deepEqual(world.me(ME).does, { playercake: false });
    await world.play(20000);
    assert.deepEqual(world.errors, []);
  } finally { await world.close(); }
});
