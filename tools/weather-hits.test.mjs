// What a snowball does to the companion it hits, and being buried by snow (engine/weather/hits.js, bury.js, reactions.js), with the runtime's real
// `strike`: which reaction it is, to which side, how it ends, and that nothing of it is left on anybody.   node --test tools/weather-hits.test.mjs
import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { snowy, leftOn, SHELF, MIDDLE } from './lib/snow-hits.mjs';

const { env, wait } = await import('../engine/core.js');
const { FLOOR } = await import('../engine/world.js');
const { holdIdle } = await import('../engine/companion.js');
const { props } = await import('../engine/stage.js');
const { overSomebody } = await import('../engine/apart.js');
const { canSee } = await import('../engine/clickable.js');
const { travelTo } = await import('../engine/travel.js');
const { clockNow } = await import('../engine/clock.js');
const { SNOW_WEATHER } = await import('../engine/weather/snow.js');
const { createHits } = await import('../engine/weather/hits.js');

const SMALL = 2, BIG = MIDDLE + 1, FRAME = 33, { hits: rules, buried, reacting } = SNOW_WEATHER;
const everyone = JSON.parse(readFileSync(new URL('../companions/index.json', import.meta.url)));
const frames = ms => Math.ceil(ms / FRAME);
const random = Math.random;
let w = null, live = null;
afterEach(async () => { Math.random = random; holdIdle(false); delete globalThis.matchMedia; await live?.stop(); w = live = null; });
async function screen(options) { w = await snowy(options); live = w.live; return w; }
const chance = value => { Math.random = () => value; };
const run = (me, action) => live.runtime.commands.run(me, action);
const forever = async g => { for (;;) await wait(1000, g); };
const specks = () => [...props].filter(p => p.kind === 'specks').length;
// How far it turned to either side in the next `n` frames, and how it was then: { most, least, jump, sink, fell }.
async function watch(me, n) {
  const seen = { most: 0, least: 0, jump: 0, sink: 0, fell: false };
  for (let i = 0; i < n; i++) {
    await live.step();
    seen.most = Math.max(seen.most, me.rot); seen.least = Math.min(seen.least, me.rot);
    seen.jump = Math.max(seen.jump, Math.abs(me.jump)); seen.sink = Math.max(seen.sink, me.sink); seen.fell ||= !me.anchor;
  }
  return seen;
}
function asEver(me, what = me.design.id) {
  assert.deepEqual([leftOn(me), me.pose.eyes, live.errors], [[], 'center', []], what);
}
const ends = async (me, most = 1200) => { assert.ok(await live.until(() => w.log.at(-1) === 'put back' && me.idle, most), `${me.design.id}: it ends (${w.log})`); await live.step(2); };

test('the numbers the rules name', () => {
  const { middle, again, many, within, ducks, edge } = rules, { units, within: atOnce, waits } = buried;
  assert.deepEqual({ middle, again, many, within, ducks, edge, units, atOnce, waits, sticks: SNOW_WEATHER.specks.sticks, lies: reacting.lies },
    { middle: 6, again: 4000, many: 3, within: 60000, ducks: 20000, edge: 10, units: 10, atOnce: 500, waits: 1500, sticks: 2000, lies: 1200 });
  assert.equal(Math.round(rules.wakes * 100), 33);
});

// ---------- standing and walking ----------

for (const dir of [1, -1]) {
  test(`a small one from the ${dir > 0 ? 'left' : 'right'}: a flinch away from it, and it stands there as before`, async () => {
    await screen({ surfaces: [SHELF] });
    const me = w.place('bit', 'shelf', 500);
    assert.equal(w.throwAt('bit', SMALL, { dir }), 'stop');
    const { most, least, fell } = await watch(me, frames(reacting.jolt));
    assert.ok((dir > 0 ? most : -least) > 0.15 && (dir > 0 ? -least : most) < 0.05 && !fell, `${least} to ${most}`);
    await ends(me);
    asEver(me); assert.equal(me.x, 500);
  });

  test(`a middle one from the ${dir > 0 ? 'left' : 'right'}: it's bowled over to the other side, and gets up`, async () => {
    await screen({ surfaces: [SHELF] });
    const me = w.place('bit', 'shelf', 500);
    assert.equal(w.throwAt('bit', BIG, { dir }), 'stop');
    const { most, least, fell } = await watch(me, frames(1200));
    assert.ok((dir > 0 ? most : -least) > 1.5 && (dir > 0 ? -least : most) < 0.1 && !fell, `${least} to ${most}`);
    await ends(me);
    asEver(me);
    assert.ok((me.x - 500) * dir > 0 && Math.abs(me.x - 500) <= reacting.slides * me.s + 1, 'pushed along a little');
  });
}

test('from which size on it is a middle one goes by the size of whom it hits', async () => {
  await screen({ ids: ['bit', 'duck'] });
  live.runtime.setCompanion('bit', { size: 2 });
  await live.step(5);
  const big = w.me('bit'), small = w.me('duck');
  assert.ok(big.s > small.s);
  const ball = { r: MIDDLE + 0.1, vx: 300, vy: 0 }, at = me => ({ ...ball, x: me.bbox.l, y: (me.bbox.t + me.bbox.b) / 2 });
  w.hits.hit(big, at(big)); w.hits.hit(small, at(small));
  let one = 0, other = 0;
  for (let i = 0; i < 30; i++) { await live.step(); one = Math.max(one, Math.abs(big.rot)); other = Math.max(other, Math.abs(small.rot)); }
  assert.ok(one < 0.5 && other > 1.2, `${one}, ${other}`);
});

// Two that rest over each other, one of whom steps aside (engine/apart.js): hit so many frames after it set out, or the other one is. `asleep`: the other one sleeps and never goes.
for (const asleep of [false, true]) for (const [who, size] of [['the one on its way', SMALL], ['the one on its way', BIG], ...(asleep ? [] : [['the other one', BIG]])]) {
  test(`stepping aside, ${who} is hit by a ${size === BIG ? 'middle' : 'small'} one: soon both stand clear of each other${asleep ? ', also when the other one sleeps' : ''}`, async () => {
    for (const after of [1, 5, 12]) {
      await live?.stop(); live = null;
      await screen({ ids: ['bit', 'clawd'], surfaces: [SHELF], alive: true, options: { activity: 'background' } });
      const all = ['bit', 'clawd'].map(w.me), clear = () => !all.some(overSomebody), there = () => all.every(me => !me.moving && me.anchor && (me.idle || me === sleeper)), sleeper = asleep ? all[0] : null;
      const awake = async (done, most) => { for (let i = 0; i < most; i++) { live.input({ type: 'activity' }); await live.step(); if (done()) return true; } return false; };
      assert.ok(await awake(there, 1500));
      for (const { design } of all) w.place(design.id, 'shelf', 500);
      if (sleeper) w.sleep(sleeper.design.id);
      const goer = () => all.find(me => me.moving && me !== sleeper);
      assert.ok(await awake(goer, 600), 'one goes');
      const one = goer(), hit = who === 'the other one' ? all.find(me => me !== one) : one;
      await live.step(after - 1);
      assert.equal(w.throwAt(hit.design.id, size), 'stop');
      const { gen } = hit;
      assert.ok(await awake(() => hit.gen !== gen || hit.idle, 600));
      assert.ok(await awake(() => there() && clear(), 450), `after ${after} frames: at ${all.map(me => me.x)}`);      // (within a quarter of a minute)
      for (const me of all) assert.deepEqual([me.anchor.ledge.id, me.rot, me.jump], ['shelf', 0, 0], me.design.id);
      assert.deepEqual(live.errors, []);
    }
  });
}

test('the ball says to whoever it meets who let go of it: the person, or which companion', async () => {
  await screen({ ids: ['bit', 'duck'], surfaces: [SHELF] });
  const me = w.place('bit', 'shelf', 500), duck = w.place('duck', 'shelf', 800);
  w.rollAt('bit', MIDDLE); await live.step(30);
  assert.deepEqual([w.met.length > 0, ...new Set(w.met.map(({ from }) => from))], [true, null]);
  await ends(me); w.met.length = 0;
  w.place('bit', 'shelf', 500);
  w.rollAt('bit', MIDDLE); w.ball().from = duck; await live.step(30);
  assert.deepEqual([w.met.length > 0, ...new Set(w.met.map(({ from }) => from))], [true, duck]);
});

test('a ball that comes from above knocks it over to the side it did not hit', async () => {
  await screen({ surfaces: [SHELF] });
  const me = w.place('bit', 'shelf', 500);
  await live.step();
  w.hits.hit(me, { x: me.x + 10, y: me.bbox.t, r: BIG, vx: 60, vy: 900 });
  const { most, least } = await watch(me, frames(1000));
  assert.ok(least < -1.4 && most < 0.1, `${least} to ${most}`);
});

test('walking: it is stopped where it is, takes it, and does something else then', async () => {
  await screen({ surfaces: [SHELF] });
  const me = w.place('bit', 'shelf', 300);
  let arrived = false;
  run(me, async g => { await travelTo({ ledge: me.anchor.ledge, dx: 700, rest: 'stand' }, g, 'walk'); arrived = true; });
  assert.ok(await live.until(() => me.moving && me.x > 380, 200));
  const { x } = me;
  assert.equal(w.throwAt('bit', SMALL), 'stop');
  await live.step(3);
  assert.deepEqual([w.log, Math.abs(me.x - x) < 12], [['begins'], true]);
  await ends(me);
  asEver(me); assert.equal(arrived, false);
});

test('sitting on the edge or leaning on something it stays like that after a small one', async () => {
  await screen({ surfaces: [SHELF] });
  const me = w.place('bit', 'shelf', 500, 'sit');
  await live.step(2);
  assert.equal(me.pose.sit, true);
  w.throwAt('bit', SMALL);
  await ends(me);
  asEver(me); assert.deepEqual([me.anchor.rest, me.pose.sit], ['sit', true]);
});

// ---------- the end of a window ----------

for (const [units, falls] of [[rules.edge - 0.5, true], [rules.edge + 0.5, false]]) for (const dir of [1, -1]) {
  test(`${units} units from the ${dir > 0 ? 'right' : 'left'} end of a window it ${falls ? 'falls off there' : 'stays up'}`, async () => {
    await screen({ surfaces: [SHELF] });
    const me = w.place('bit', 'shelf', 500), half = me.shape.bw / 2 * me.s, end = dir > 0 ? SHELF.x2 : SHELF.x1;
    w.place('bit', 'shelf', end - dir * (half + units * env.S));
    await live.step();
    w.throwAt('bit', BIG, { dir });
    await ends(me);
    asEver(me);
    assert.equal(me.anchor.ledge === FLOOR, falls);
    if (falls) assert.ok((me.x - end) * dir > 0, 'past that end');
  });
}
test('next to one end, hit towards the other: it stays up', async () => {
  await screen({ surfaces: [SHELF] });
  const me = w.place('bit', 'shelf', SHELF.x2 - 40);
  await live.step();
  w.throwAt('bit', BIG, { dir: -1 });
  await ends(me);
  assert.equal(me.anchor.ledge.id, 'shelf');
});
for (const dir of [1, -1]) test(`where the floor or the screen ends nobody falls off (${dir > 0 ? 'right' : 'left'})`, async () => {
  const wide = { ...SHELF, x1: 0, x2: 1200 };
  await screen({ surfaces: [wide] });
  const me = w.me('bit');
  for (const on of ['floor', 'shelf']) {
    const x = dir > 0 ? 1160 : 40;
    w.place('bit', on, x);
    await live.step(200);                                  // (so long that it can be hit again)
    assert.equal(w.throwAt('bit', BIG, { dir }), 'stop');
    const { fell } = await watch(me, 60);
    assert.equal(fell, false, on);
    assert.equal(me.x, x, on);
    await ends(me); asEver(me);
    await live.step(24);                                  // another visibility check
    assert.equal(me.anchor?.ledge.id, on);
  }
});
test('a host can make the floor narrower than the screen: nobody falls off that either', async () => {
  await screen();
  live.screen.floor = { x1: 200, x2: 1000, y: 790 };
  const me = w.place('bit', 'floor', 960);
  await live.step();
  w.throwAt('bit', BIG);
  assert.equal((await watch(me, 60)).fell, false);
  await ends(me); asEver(me);
});

// ---------- in the air ----------

const inTheAir = () => w.letGo('bit', 500, 200);
test('falling: a small one leaves only snow on it, a middle one knocks it head over heels, and it comes down', async () => {
  await screen();
  const me = w.me('bit');
  await inTheAir();
  const { gen } = me;
  assert.equal(w.throwAt('bit', SMALL), 'stop');
  await live.step(2);
  assert.deepEqual([me.gen, w.log, specks()], [gen, [], 1]);
  assert.ok(await live.until(() => me.idle, 300)); await live.step(120);
  await inTheAir();
  const { x, y } = me;
  assert.equal(w.throwAt('bit', BIG), 'stop');
  await live.step(3);
  assert.ok(Math.abs(me.y - y) < 40 && me.x > x, 'from where it was');
  const { most } = await watch(me, 20);
  assert.ok(most > 5, `${most}`);
  await ends(me); asEver(me);
  assert.equal(me.anchor.ledge, FLOOR);
});
test('high up in a jump on its surface it is in the air, in a step or a hop it is not', async () => {
  await screen();
  const me = w.me('bit');
  let high = 5 * me.s;
  run(me, async g => { me.jump = high; await forever(g); });
  await live.step(2);
  assert.equal(w.throwAt('bit', SMALL), 'stop');
  await live.step(2);
  assert.deepEqual(w.log, []);
  me.jump = high = 3 * me.s;
  await live.step(frames(rules.again) + 2);
  w.throwAt('bit', SMALL);
  await live.step(2);
  assert.deepEqual(w.log, ['begins']);
});

// ---------- asleep and hanging ----------

const asleep = me => { w.sleep(me.design.id); return live.step(3); };
test('asleep: from a small one it wakes one time in three, as from a click, and sleeps on otherwise', async () => {
  await screen();
  const me = w.me('bit');
  await asleep(me);
  const { gen } = me;
  for (const [value, wakes] of [[0.4, false], [0.3, true]]) {
    chance(value);
    assert.equal(w.throwAt('bit', SMALL), 'stop');
    assert.equal(!!me.wakeRequest, wakes, `${value}`);
    await live.step(frames(rules.again) + 1);
    assert.deepEqual([me.gen, me.sleeping, w.log], [gen, true, []]);
  }
});
test('asleep: a middle one wakes it and bowls it over, at Still too', async () => {
  for (const activity of ['normal', 'still']) {
    await screen();
    const me = w.me('bit');
    live.runtime.setCompanion('bit', { activity });
    await live.step(5);
    await asleep(me);
    w.throwAt('bit', BIG);
    const { most } = await watch(me, 30);
    assert.ok(most > 1.4 && !me.sleeping, activity);
    await ends(me); asEver(me);
    await live.stop();
  }
  live = null;
});

const UNDER = { id: 'under', ownerId: null, x1: 300, x2: 700, y: 200, room: 600, scale: 4 };
async function hanging({ sleeps = false } = {}) {
  await screen({ undersides: [UNDER] });
  const me = w.hang('bit', sleeps);
  await live.step(3);
  return me;
}
test('hanging: a small one makes it swing, and it goes on hanging as it did', async () => {
  const me = await hanging(), { x, y, rot } = me, { ledge } = me.anchor;
  w.throwAt('bit', SMALL);
  let far = 0;
  for (let i = 0; i < frames(reacting.swinging + 3000); i++) { await live.step(); far = Math.max(far, Math.abs(me.rot - Math.PI)); assert.equal(me.anchor?.rest, 'hang', `${i}`); }
  assert.ok(far > 0.2, `${far}`);
  assert.deepEqual([me.x, me.y, me.rot, me.anchor.ledge, me.idle, me.pose.armL, me.pose.armR], [x, y, rot, ledge, true, 'side', 'side']);
});
test('hanging upright, by its arms or stuck on: a small one makes it swing below where it holds on, never over it', async () => {
  const me = await hanging();
  Object.assign(me, { rot: 0, rotAround: 'top', jump: -(me.shape.bh + me.shape.leg) * me.s });
  Object.assign(me.pose, { armL: 'hold', armR: 'hold' });
  await live.step(2);
  const { x, y, jump } = me;
  w.throwAt('bit', SMALL);
  let far = 0;
  for (let i = 0; i < frames(reacting.swinging + 300); i++) {
    await live.step(); far = Math.max(far, Math.abs(me.rot));
    assert.ok(Math.abs(me.rot) < 1 && me.bbox.t > UNDER.y - 3 * me.s, `${i}: turned ${me.rot}, its top at ${me.bbox.t}`);
  }
  assert.ok(far > 0.2, `${far}`);
  assert.deepEqual([me.x, me.y, me.jump, me.rot, me.rotAround, me.pose.armL, me.anchor.rest], [x, y, jump, 0, 'top', 'hold', 'hang']);
});
test('hanging: a middle one makes it let go, awake or asleep', async () => {
  for (const sleeps of [false, true]) {
    const me = await hanging({ sleeps });
    w.throwAt('bit', BIG);
    await live.step(12);
    assert.ok(!me.anchor && !me.sleeping && me.y > 200, `${sleeps}`);
    await ends(me); asEver(me);
    await live.stop();
  }
  live = null;
});
test('asleep and hanging: a small one is as for one that sleeps', async () => {
  const me = await hanging({ sleeps: true }), { gen } = me;
  chance(0.9);
  assert.equal(w.throwAt('bit', SMALL), 'stop');
  await live.step(60);
  assert.deepEqual([me.gen, me.anchor.rest, me.sleeping, w.log], [gen, 'hang', true, []]);
});

// ---------- in a large one ----------
// (The ride itself: tools/weather-big.test.mjs.)
test('while it goes along inside a large ball nothing else of the weather hits it', async () => {
  await screen({ surfaces: [{ ...SHELF, x2: 1500 }], width: 1600 });
  w.place('bit', 'shelf', 500); await live.step();
  w.rollAt('bit', 13);
  const inside = () => !!w.ball()?.riders.some(one => one.since !== null);
  assert.ok(await live.until(inside, 60));
  const { gen } = w.me('bit');
  for (let k = 0; k <= Math.ceil(rules.again / FRAME); k++) { Object.assign(w.ball(), { x: 600, vx: 1200 }); await live.step(); }     // (by then anybody else could be hit again)
  assert.deepEqual([w.throwAt('bit', 2), w.throwAt('bit', 8), w.throwAt('bit', 13, { thrown: true })], ['through', 'through', 'through']);
  await live.step(5);
  assert.deepEqual([inside(), w.me('bit').gen, w.log], [true, gen, ['begins']]);
});

// ---------- at Still, and held still ----------

test('at Still it only flinches, from a middle one too, and is at Still again', async () => {
  await screen({ surfaces: [SHELF], alive: true });
  const me = w.me('bit');
  live.runtime.setCompanion('bit', { activity: 'still' });
  await live.step(5);
  for (const size of [SMALL, BIG]) {
    w.place('bit', 'shelf', SHELF.x2 - 40, 'sit');
    await live.step(frames(rules.again) + 1);
    w.throwAt('bit', size);
    const { most, fell } = await watch(me, frames(1200));
    assert.ok(most > 0.1 && most < 0.5 && !fell, `${most}`);
    assert.ok(await live.until(() => w.log.at(-1) === 'put back', 200));
    await live.step(300);
    assert.deepEqual([me.anchor.ledge.id, me.anchor.rest, me.x, me.rot], ['shelf', 'sit', SHELF.x2 - 40, 0]);
  }
});
test('at Still and falling: a middle one is as for one that falls', async () => {
  await screen();
  live.runtime.setCompanion('bit', { activity: 'still' });
  await inTheAir();
  w.throwAt('bit', BIG);
  const { most } = await watch(w.me('bit'), 20);
  assert.ok(most > 5, `${most}`);
  await ends(w.me('bit')); asEver(w.me('bit'));
});
test('where the host holds everybody still it never turns or jumps; what the system says about motion changes nothing', async () => {
  globalThis.matchMedia = () => ({ matches: true });
  await screen({ surfaces: [SHELF] });
  const me = w.place('bit', 'shelf', 500);
  await live.step();
  w.throwAt('bit', BIG);
  assert.ok((await watch(me, 30)).most > 1.4);
  await ends(me); await live.step(frames(rules.again));
  holdIdle(true);
  for (const size of [SMALL, BIG]) {
    w.throwAt('bit', size);
    const { most, least, jump, fell } = await watch(me, 90);
    assert.deepEqual([most, least, jump, fell], [0, 0, 0, false]);
    await ends(me); asEver(me); await live.step(frames(rules.again));
  }
});

// ---------- whom it flies through, and who goes on with what it does ----------

test('in the hand it flies through, and on to a second one behind', async () => {
  await screen({ ids: ['bit', 'duck'] });
  live.runtime.commands.hold('bit', { x: 500, y: 400, pointerId: 1 });
  await live.step(3);
  assert.deepEqual([w.throwAt('bit', BIG), w.throwAt('duck', BIG), specks()], ['through', 'stop', 1]);
});
test('for four seconds after a hit the next one flies through', async () => {
  await screen();
  assert.equal(w.throwAt('bit', SMALL), 'stop');
  await live.step(frames(rules.again) - 1);
  assert.equal(w.throwAt('bit', BIG), 'through');
  await live.step(1);
  assert.equal(w.throwAt('bit', BIG), 'stop');
});
for (const [how, begin] of Object.entries({
  'in a game with a friend': () => { live.runtime.commands.runGroup([w.me('bit'), w.me('duck')], async ([g]) => forever(g)); },
  'the host of a party before it began': () => { w.me('bit').hosting = true; },
  'dancing': () => { w.me('bit').dancing = true; },
})) test(`${how}: snow on it, and it goes on with that`, async () => {
  await screen({ ids: ['bit', 'duck'] });
  begin();
  await live.step(2);
  const me = w.me('bit'), before = [me.gen, w.me('duck').gen];
  for (const size of [SMALL, BIG]) {
    assert.equal(w.throwAt('bit', size), 'stop');
    await live.step(2);
    assert.deepEqual([me.gen, w.me('duck').gen, w.log, specks()], [...before, [], 1]);
    await live.step(frames(rules.again));
  }
  me.hosting = me.dancing = false;
});

test('whoever has something with others is not asked to take it, and sleeps on', async () => {
  await screen();
  const me = w.me('bit');
  let asked = 0;
  const hits = createHits({ kind: SNOW_WEATHER, host: { cast: () => [me], hittable: () => 'busy', strike: () => { asked++; return true; } } });
  chance(0);
  me.sleeping = true;
  for (const r of [SMALL, BIG]) { assert.equal(hits.hit(me, { x: me.x, y: me.y - 5, r, vx: 1, vy: 0 }), 'stop'); await live.step(frames(rules.again) + 1); }
  assert.deepEqual([asked, !!me.wakeRequest], [0, false]);
  me.sleeping = false;
});

// ---------- ducking ----------

async function hitThrice(size = SMALL, gap = 4500) {
  for (let i = 0; i < rules.many; i++) { if (i) await live.step(frames(gap)); assert.equal(w.throwAt('bit', size), 'stop', `${i + 1}`); }
}
for (const size of [SMALL, BIG]) test(`after the third ${size === BIG ? 'middle' : 'small'} hit in a minute it ducks for twenty seconds, and one can see it begin and end`, async () => {
  await screen({ surfaces: [SHELF] });
  const me = w.place('bit', 'shelf', 500);
  await live.step();
  await hitThrice(size, 5000);
  assert.ok(await live.until(() => me.sink > 0.2, 200), 'it goes down');
  let down = 0, high = 1;
  while (me.sink > 0.05 && down < 2000) { await live.step(); down++; if (down === 20 || down === 300) assert.equal(w.throwAt('bit', BIG), 'through'); if (down === 26) high = me.sink; }
  assert.equal(high, 1, 'it hides when one flies over');
  assert.ok(Math.abs(down * FRAME - rules.ducks) < 700, `${down * FRAME} ms`);
  await ends(me); asEver(me);
  assert.equal(me.x > 499 && me.anchor.ledge.id === 'shelf', true);
  assert.equal(w.throwAt('bit', SMALL), 'stop', 'and it can be hit again');
  assert.equal((await watch(me, 150)).sink, 0, 'they are counted anew');
});
test('a ball of another companion\'s hits only who is free, and nothing of it counts for the person\'s: not the while in which every other one flies through, nor for the third hit', async () => {
  await screen({ ids: ['bit', 'clawd'], surfaces: [SHELF] });
  const me = w.place('bit', 'shelf', 500), from = w.place('clawd', 'shelf', 900);
  await live.step();
  // Theirs one after the other: for a moment the next one flies through. The person's hits all the same, and after that nobody's.
  assert.deepEqual([w.throwAt('bit', SMALL, { from }), w.throwAt('bit', SMALL, { from }), w.throwAt('bit', SMALL, { thrown: true }), w.throwAt('bit', SMALL, { thrown: true }), w.throwAt('bit', SMALL, { from })], ['stop', 'through', 'stop', 'through', 'through']);
  await ends(me); await live.step(frames(rules.again));
  // Many of theirs, and it doesn't duck.
  for (let k = 0; k < 5; k++) { assert.equal(w.throwAt('bit', SMALL, { from }), 'stop'); assert.equal((await watch(me, frames(rules.again) + 2)).sink, 0, `after ${k + 1}`); }
  // Two more of the person's, and with that one from before it does.
  for (let k = 0; k < 2; k++) { assert.equal(w.throwAt('bit', SMALL, { thrown: true }), 'stop'); if (!k) await watch(me, frames(rules.again) + 2); }
  assert.ok(await live.until(() => me.sink > 0.2, 200), 'then it goes down');
  assert.equal(w.throwAt('bit', SMALL, { from }), 'through', 'where theirs don\'t hit it either');
});
test('after a ball of another companion\'s it does what goes with that one, and only after the person\'s it may throw at the pointer', async () => {
  await screen({ ids: ['bit', 'clawd'], surfaces: [SHELF] });
  const me = w.place('bit', 'shelf', 500), from = w.place('clawd', 'shelf', 900), did = [];
  await live.step();
  for (const size of [SMALL, BIG]) {
    assert.equal(w.throwAt('bit', size, { from, back: async g => { did.push(g.me); } }), 'stop');
    await ends(me); await live.step(frames(rules.again));
  }
  assert.deepEqual(did, [me, me]);
  assert.equal(w.backs, 0);
  assert.equal(w.throwAt('bit', SMALL, { thrown: true }), 'stop');
  await ends(me);
  assert.deepEqual([did.length, w.backs], [2, 1]);
});
test('one that is busy with others isn\'t hit by a ball of another companion\'s: that flies through, and no snow sticks to it', async () => {
  await screen({ ids: ['bit', 'clawd'], surfaces: [SHELF] });
  const me = w.place('bit', 'shelf', 500), from = w.place('clawd', 'shelf', 900);
  await live.step();
  w.busy = true;
  assert.equal(w.throwAt('bit', SMALL, { from }), 'through');
  assert.deepEqual([me.rot, specks()], [0, 0]);
});
test('three hits in more than a minute: it does not duck', async () => {
  await screen();
  await hitThrice(SMALL, rules.within / 2 + 200);
  assert.equal((await watch(w.me('bit'), 200)).sink, 0);
});
test('ducking and picked up: it can be hit again', async () => {
  await screen();
  const me = w.me('bit');
  await hitThrice();
  assert.ok(await live.until(() => me.sink > 0.2, 200));
  live.runtime.commands.hold('bit', { x: 500, y: 200, pointerId: 1 });
  await live.step(2);
  live.input({ type: 'up', x: 500, y: 200, pointerId: 1 });
  assert.ok(await live.until(() => me.idle && !me.moving, 300));
  asEver(me);
  await live.step(frames(rules.again));
  assert.equal(w.throwAt('bit', SMALL), 'stop');
});

// ---------- the snow on it ----------

// Where the specks are painted now: their squares in the drawing they belong to.
function speckSquares(me) {
  const [prop] = [...props].filter(p => p.kind === 'specks'), was = env.ctx, at = [];
  if (!prop) return at;
  const { s, y, pivot, lift } = me.hit;
  env.ctx = { save() {}, restore() {}, translate(x, down) { assert.deepEqual([x, down], [me.hit.x, pivot]); }, rotate(a) { assert.equal(a, me.hit.rot); }, fillRect: (l, t) => at.push([l / s, (t - y + pivot) / s - lift]) };
  try { prop.drawFront(clockNow()); } finally { env.ctx = was; }
  return at;
}
test('the snow sticks to its body for two seconds, whatever it does, and never beside it', async () => {
  for (const id of ['bit', 'goldfish', 'snail', 'spider', 'zeus', 'clippy']) {
    await screen({ ids: [id], surfaces: [SHELF] });
    const me = w.place(id, 'shelf', 500);
    await live.step(2);
    run(me, async g => { await travelTo({ ledge: me.anchor.ledge, dx: 650, rest: 'stand' }, g, 'walk'); await forever(g); });
    await live.step(2);
    w.hits.stick(me, me.bbox.l, (me.bbox.t + me.bbox.b) / 2, 4);
    let n = 0;
    for (let i = 0; i < frames(2000) - 1; i++) {
      await live.step();
      const seen = canSee(me.look, 0), body = new Set(me.rig.px.filter(seen).map(([c, r]) => `${c},${r}`)), squares = speckSquares(me);
      assert.ok(squares.length >= 3, `${id}: ${squares.length} at ${i}`);
      for (const [c, r] of squares) assert.ok(body.has(`${Math.round(c)},${Math.round(r)}`) && Math.abs(c - Math.round(c)) < 1e-6, `${id}: ${c}, ${r}`);
      n = squares.length;
    }
    assert.ok(n);
    await live.step(frames(500));
    assert.equal(specks(), 0, id);
    await live.stop();
  }
  live = null;
});
test('taken off the screen it leaves no snow behind', async () => {
  await screen({ ids: ['bit', 'duck'] });
  const me = w.me('bit');
  w.throwAt('bit', SMALL);
  await live.step(3);
  assert.ok(speckSquares(me).length > 3);
  live.runtime.setOnScreen('bit', false);
  assert.ok(await live.until(() => !live.cast.includes(me), 30));
  assert.deepEqual(speckSquares(me), []);
  await live.step(frames(2500));
  assert.equal(specks(), 0);
});

// ---------- cut short ----------

test('its window closes just as it is bowled over: it falls, and goes on with its life', async () => {
  for (const after of [0, 3, 15, 40, 90]) {
    await screen({ surfaces: [SHELF] });
    const me = w.place('bit', 'shelf', 500);
    await live.step();
    w.throwAt('bit', BIG);
    await live.step(after);
    live.screen.surfaces.length = 0;
    assert.ok(await live.until(() => me.anchor?.ledge === FLOOR && me.idle, 400), `${after}`);
    asEver(me, `${after}`);
    assert.equal(w.log.filter(what => what === 'put back').length, 1, `${after}`);
    await live.stop();
  }
  live = null;
});

// ---------- being buried ----------

const heaps = () => [...props].filter(p => p.kind === 'snowHeap');
for (const [units, sum] of [[[3.3, 3.3, 3.3], 9.9], [[3.4, 3.3, 3.3], 10]]) test(`${sum} units at once ${sum < 10 ? 'only burst on it' : 'bury it up to its eyes, and it digs itself out'}`, async () => {
  await screen({ surfaces: [SHELF] });
  const me = w.place('bit', 'shelf', 500), before = me.gen;
  await live.step();
  const lumps = w.drop('bit', units);
  assert.ok(await live.until(() => w.landed.length === 3, 60));
  assert.deepEqual(new Set(w.landed), new Set(lumps), 'their snow lies there then');
  await live.step(3);
  if (sum < 10) { assert.deepEqual([me.gen, heaps().length, w.log, specks()], [before, 0, [], 1]); return; }
  assert.equal(heaps().length, 1);
  await live.step(frames(buried.heaps));
  const [heap] = heaps(), eyes = new Set(), at = [me.x, me.y];
  const tall = me.shape.bh + me.shape.leg;
  assert.ok(heap.high * env.S > 0.2 * tall * me.s && heap.high * env.S < 0.8 * tall * me.s, `${heap.high}`);
  for (let i = 0; i < frames(buried.waits) - 4; i++) { await live.step(); eyes.add(me.pose.eyes); assert.deepEqual([me.x, me.y, me.rot, me.jump, me.bob, me.sink], [...at, 0, 0, 0, 0]); }
  assert.ok(eyes.has('left') && eyes.has('right') && eyes.has('up'), [...eyes].join());
  assert.ok((await watch(me, 40)).jump > 3 * me.s, 'out it jumps');
  await ends(me); asEver(me);
});
test('the units count for half a second', async () => {
  await screen();
  await live.step();
  w.drop('bit', [5]); await live.step(frames(buried.within) + 4);
  w.drop('bit', [5.5]); await live.step(40);
  assert.deepEqual([w.landed.length, w.log], [2, []]);
  w.drop('bit', [5]); await live.step(3); w.drop('bit', [5]); await live.step(30);
  assert.deepEqual(w.log, ['begins']);
});
test('each lump counts once, however the frames fall, and for the first it meets', async () => {
  await screen({ ids: ['bit', 'duck'], surfaces: [SHELF] });
  w.place('bit', 'shelf', 500); w.place('duck', 'floor', 500);
  await live.step();
  w.drop('bit', [6]); for (const lump of w.clumps.chunks) lump.lump.toY = FLOOR.geom().y;
  let most = 0;
  for (let i = 0; i < 60; i++) { await live.step(); most = Math.max(most, specks()); }
  assert.deepEqual([w.landed.length, most, w.log], [1, 1, []]);
});
test('falling past two in one frame it is on the upper one that it bursts', async () => {
  for (const ids of [['bit', 'duck'], ['duck', 'bit']]) {
    await screen({ ids, surfaces: [SHELF] });
    w.place(ids[0], 'shelf', 500); w.place(ids[1], 'floor', 500);
    await live.step();
    const [lump] = w.drop(ids[0], [4]), [one] = w.clumps.chunks;
    Object.assign(lump, { toY: FLOOR.geom().y });
    await live.step(2);
    one.vy = 20000;
    await live.step(2);
    assert.deepEqual([w.landed.length, speckSquares(w.me(ids[0])).length > 0, specks()], [1, true, 1], ids[0]);
    await live.stop();
  }
  live = null;
});
test('who stands in the snow that comes off is not hit by it', async () => {
  await screen({ surfaces: [SHELF] });
  const me = w.place('bit', 'shelf', 500);
  await live.step();
  const lumps = w.drop('bit', [8, 8]);
  for (const one of w.clumps.chunks) { one.y = me.y - 2; one.lump.y = me.y - 2; one.lump.toY = FLOOR.geom().y; }
  assert.ok(await live.until(() => w.landed.length === lumps.length, 90));
  assert.deepEqual([w.log, specks()], [[], 0]);
});
test('a ball and enough snow in one frame: the ball, and the snow falls through', async () => {
  await screen();
  const me = w.me('bit');
  w.drop('bit', [6, 6]);
  for (const one of w.clumps.chunks) { one.wait = 0; one.y = me.bbox.t - 1; one.vy = 400; }
  w.before = () => w.throwAt('bit', BIG);
  await live.step(4);
  assert.deepEqual([w.log, heaps().length], [['begins'], 0]);
  await ends(me); asEver(me);
});
test('busy with others it is not buried, in the hand it is not even hit', async () => {
  await screen({ ids: ['bit', 'duck'] });
  w.me('bit').dancing = true;
  await live.step();
  w.drop('bit', [8, 8]); await live.step(40);
  assert.deepEqual([w.log, specks()], [[], 1]);
  w.me('bit').dancing = false;
  await live.step(90);
  live.runtime.commands.hold('bit', { x: 500, y: 300, pointerId: 1 });
  await live.step(3);
  w.drop('bit', [8, 8]); await live.step(60);
  assert.deepEqual([w.log, specks(), w.landed.length], [[], 0, 4]);
});
test('hanging by its feet it only gets snow on it', async () => {
  await screen({ undersides: [UNDER] });
  const me = w.hang('bit');
  await live.step(3);
  w.drop('bit', [8, 8]);
  assert.ok(await live.until(() => specks(), 30));
  await live.step(20);
  assert.deepEqual([me.anchor?.rest, heaps().length, w.log], ['hang', 0, []]);
});
test('asleep in its bed it is buried as well, and it is awake then', async () => {
  await screen();
  const me = w.me('bit');
  await asleep(me);
  w.drop('bit', [6, 6]);
  assert.ok(await live.until(() => heaps().length, 60));
  assert.equal(me.sleeping, false);
  await ends(me); asEver(me);
});

// ---------- everybody ----------

for (const [name, size] of [['small', SMALL], ['middle', BIG]]) for (const dir of [1, -1]) {
  test(`every one, hit by a ${name} one from the ${dir > 0 ? 'left' : 'right'}: nothing is left on it, and it goes on with its life`, async () => {
    await screen({ ids: everyone, surfaces: [{ ...SHELF, x1: 50, x2: 1150 }] });
    for (const id of everyone) w.place(id, 'shelf', 600);
    await live.step(3);
    for (const id of everyone) assert.equal(w.throwAt(id, size, { dir }), 'stop', id);
    await live.step(4);
    assert.equal(w.reactions, everyone.length, 'each one takes it');
    assert.ok(await live.until(() => everyone.every(id => w.me(id).idle), 400));
    await live.step(2);
    for (const id of everyone) { asEver(w.me(id)); assert.equal(w.me(id).anchor.ledge.id, 'shelf', id); }
    assert.deepEqual([w.log.filter(what => what === 'over').length, w.log.filter(what => what === 'put back').length, specks()], [everyone.length, everyone.length, 0]);
    let went = 0;
    for (const id of everyone) run(w.me(id), async g => { await travelTo({ ledge: w.me(id).anchor.ledge, dx: 300, rest: 'stand' }, g, 'walk'); went++; });
    assert.ok(await live.until(() => went === everyone.length, 1500), `${went} went on`);
  });
}
