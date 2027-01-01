// A tiny snowman beside one of the person's own (engine/weather/parents.js, handroom.js, and what building.js, snowman.js and goingup.js have for it): which one gets one, when, how near the person's hand may be, and what ends it.
// How a tiny one is built beside one of the companions' own is in weather-beside.test.mjs. In the real runtime with the real snow, and with what a hand really does.
//   node --test tools/weather-child.test.mjs
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { stackDesk } from './lib/stack-desk.mjs';
import { leftOn } from './lib/left-on.mjs';
import { only } from './lib/snow-sizes.mjs';
import { activity as activityNow } from '../engine/activity.js';
import { hash, lerp } from '../engine/core.js';
import { holdIdle } from '../engine/companion.js';
import { hooks } from '../engine/hooks.js';
import { drawnRadius } from '../engine/weather/balllook.js';
import { ballsOf, dressOf } from '../engine/weather/manlook.js';
import { SNOW_WEATHER } from '../engine/weather/snow.js';
import { FLOOR } from '../engine/world.js';

const SECOND = 1000, MINUTE = 60 * SECOND, S = 4, TOP = 520, { building } = SNOW_WEATHER, { own } = building.beside, [LEAST, MOST] = own.after;
building.late = 0;
const WINDOW = [200, 1400, TOP], OTHER = [20, 180, 200, 400], WHO = ['bit', 'clawd'];
let desk = null, start = 6e10;
const closes = async () => { holdIdle(false); const wrong = desk?.errors ?? []; await desk?.close(); desk = null; only(); assert.deepEqual(wrong.map(String), []); };
afterEach(closes);

const men = () => hooks.weather?.snowmen() ?? { men: [], claimed: 0, finished: 0 }, near = (a, b, by = 1e-6) => Math.abs(a - b) <= by;
const plan = (who, asked = false) => hooks.weather.builds(desk.me(who[0]), who[1] ? desk.me(who[1]) : null, asked);
const stand = async (who, at, on = 'w0:top') => { who.forEach((id, i) => desk.world.place(id, on, at[i])); await desk.play(100); };
const idle = who => who.every(id => desk.me(id).idle), site = () => men().men.find(one => one.site) ?? null, child = () => men().men.find(one => !one.own && one.look.size === 'tiny' && !one.site) ?? null;
const whole = it => it.site === null && !it.stage && it.balls.length === ballsOf(it.look).length && dressOf(it.look).every(part => it.has.has(part));
// A number that a lowest ball can have as its seed: with it the snowman gets one, or none.
const gets = seed => hash(Math.floor(seed * 2 ** 30), 1, 5) < own.share, after = seed => lerp(LEAST, MOST, hash(Math.floor(seed * 2 ** 30), 2, 5));
const seedFor = (yes, from = 0) => { for (let k = from; ; k++) { const seed = (k * 0.137 + 0.01) % 1; if (gets(seed) === yes) return seed; } };
// The person has stacked one, long enough ago, and it is one that gets a tiny one. (The hand is off it, far away.)
async function big({ rs = [10, 8, 6], x = 700, windows = [WINDOW, OTHER], who = WHO, at = null, due = true, seed = seedFor(true), waits = true, ...more } = {}) {
  await closes();
  desk = await stackDesk({ who, windows, start: start += 1e8, ...more });
  await desk.until(() => idle(who), 20 * SECOND);
  await stand(who, who.map((_, i) => 60 + 60 * i), 'w1:top');
  const man = await desk.stack(x, rs);
  desk.mouse.to({ x: 5, y: 5 });
  await desk.until(() => man.woke !== null, 3 * SECOND);
  man.stack[0].seed = seed; man.gets = null;               // (and nobody has something else for it)
  if (due) man.stack[0].waited = MOST;
  await desk.lie();
  if (waits) await desk.play(own.hand + 200);
  await stand(who, at ?? [x - 130, x + 130].slice(0, who.length));
  return man;
}
function begins(who, asked = false) {
  const script = plan(who, asked);
  assert.ok(script, `${who.join(' and ')} can build one`);
  desk.runtime.commands.run(desk.me(who[0]), async g => { await script(g); });
}
async function builds(who, each = () => {}) {
  const was = men().finished;
  begins(who);
  await desk.until(site);
  const it = site();
  while (it.site) { each(it); await desk.world.frame(); }
  each(it);
  await desk.until(() => idle(who), 10 * SECOND); await desk.play(300);
  return men().finished === was + 1 ? it : null;
}

// ---------- one fitter for both kinds of parent ----------
test('one of the person\'s own gets a tiny one, close beside it and looking the same way, by one or by two', async () => {
  for (const [who, faces] of [[['bit'], 1], [['clawd', 'bit'], -1]]) {
    const man = await big(); man.faces = faces;
    if (who.length > 1) { desk.world.pass(building.again); await desk.play(100); await desk.lie(); }
    const it = await builds(who);
    assert.ok(it && whole(it), who.join());
    const gap = Math.abs(it.x - man.x) - Math.max(...man.balls.slice(0, 2).map(({ across }) => across / 2)) * man.s - it.balls[0].across / 2 * it.s;
    assert.deepEqual([it.look.size, it.look.face, it.heap === man.heap, it.who.length, men().men.length], ['tiny', faces, true, who.length, 2]);
    assert.ok(gap >= it.s - 0.01 && gap <= 4 * it.s, `${gap / it.s} of its pixels between them`);
    assert.deepEqual(who.map(id => leftOn(desk.me(id))).flat(), []);
    assert.equal(plan(who), null, 'only one');
  }
});

test('only beside one whose lowest ball is as wide as that of a big one of whoever builds it, which has two balls at least and is awake', async () => {
  for (const [rs, can] of [[[10, 8, 6], true], [[7, 6], true], [[5, 5], false], [[10], false]]) {
    await closes();
    desk = await stackDesk({ who: ['bit'], windows: [WINDOW, OTHER], start: start += 1e8 });
    await stand(['bit'], [60], 'w1:top');
    const man = await desk.stack(700, rs); desk.mouse.to({ x: 5, y: 5 });
    Object.assign(man.stack[0], { seed: seedFor(true) }); man.gets = null;
    await desk.play(own.hand + 200); man.stack[0].waited = MOST; await desk.lie();
    await stand(['bit'], [570]);
    if (rs.length > 1) assert.equal(!!plan(['bit']), can, `${rs}`); else assert.equal(plan(['bit']), null, `${rs}`);
  }
  // A larger builder's pixels are larger.
  await big({ rs: [7, 6], who: ['bit'] });
  assert.ok(plan(['bit']));
  desk.runtime.setCompanion('bit', { size: 2 }); await desk.play(200);
  assert.equal(plan(['bit']), null);
});

test('where there is no room beside the first one it is tried beside the next one, and on the other side', async () => {
  // The first is close to the end of its edge, with somebody on its other side.
  const man = await big({ x: 400 }), next = await desk.stack(1000, [10, 8, 6]);
  desk.mouse.to({ x: 5, y: 5 }); await desk.until(() => next.woke !== null, 3 * SECOND);
  Object.assign(next.stack[0], { seed: seedFor(true), waited: MOST }); next.gets = null;
  await desk.play(own.hand + 200); await desk.lie();
  await stand(['clawd'], [470]); await stand(['bit'], [1130]);
  const it = await builds(['bit']);
  assert.ok(it, 'none');
  assert.ok(Math.abs(it.x - next.x) < Math.abs(it.x - man.x));
  assert.deepEqual([next.stack[0].had, man.stack[0].had], [true, false]);
  // On either side of one, from where the builder stands.
  for (const side of [-1, 1]) { const one = await big(); await stand(['clawd'], [80], 'w1:top'); await stand(['bit'], [one.x + side * 140]); const it = await builds(['bit']); assert.equal(Math.sign(it.x - one.x), side); }
});

// ---------- the hand comes first ----------
const PRESSES = {
  'on the uppermost ball': man => desk.mouse.press(desk.top(man)),
  'on the snow': () => desk.mouse.press({ x: desk.hills()[0].parts[0].x + 20, y: desk.hills()[0].parts[0].y + 6 }),
  'on nothing of ours': () => desk.mouse.press({ x: 1000, y: 700 }),
  'reported by a move alone': () => desk.hears({ type: 'move', x: 1000, y: 700, pointerId: 1, pressed: true }),
};
test('nothing of it begins within 3.5 seconds of any press, one on the snow too, nor while a ball is in the hand anywhere on the page', async () => {
  for (const [where, presses] of Object.entries(PRESSES)) {
    const man = await big();
    if (where === 'on the snow') await desk.until(() => desk.hills().length, 5 * SECOND);
    assert.ok(plan(['bit']), 'as it is');
    presses(man); await desk.play(50);
    assert.equal(plan(['bit']), null, `${where}: while it is pressed`);
    desk.mouse.up(); desk.mouse.to({ x: 5, y: 5 });
    await desk.play(own.hand - 200);
    assert.equal(plan(['bit']), null, `${where}: right after`);
    await desk.play(400);
    assert.ok(plan(['bit']), `${where}: a while after`);
  }
  // In the hand, held still for long, far away from it.
  const man = await big(); await stand(WHO, [80, 140], 'w1:top');
  await desk.holds(1250, 200, 6); await stand(['bit'], [man.x - 130]); await desk.play(own.hand + 1000);
  assert.deepEqual([desk.ball().state, plan(['bit'])], ['inHand', null]);
});

test('it ends when a new press begins, wherever that is, until the head is on', async () => {
  for (const [where, presses] of Object.entries(PRESSES)) for (const n of [0, 1]) {
    const man = await big();
    if (where === 'on the snow') await desk.until(() => desk.hills().length, 5 * SECOND);
    begins(['bit']); await desk.until(site); await desk.until(() => site().n === n, 20 * SECOND); await desk.play(400);
    assert.equal(site()?.n, n);
    presses(man); await desk.play(40);
    assert.deepEqual([site(), child(), men().men.includes(man) || where === 'on the uppermost ball'], [null, null, true], `${where}, with ${n} on it`);
    desk.mouse.up(); await desk.until(() => idle(['bit']), 10 * SECOND);
    assert.deepEqual([leftOn(desk.me('bit')), man.stack[0].had], [[], false]);
  }
});

// Whether what the hand needs there is free of everybody and of the tiny one: a press on the uppermost ball, which nobody is before, the place of a third, and a way there from one side.
function isClear(man, r = man.stack.at(-1).r) {
  const { x, y } = desk.place(man, r), R = drawnRadius(r), top = desk.top(man), Q = man.balls.at(-1).across / 2 * man.s, all = [...[...WHO, 'bee'].map(id => desk.me(id)).filter(me => me?.bbox).map(({ bbox: { l, t, r, b } }) => ({ l, t, r, b })),
    ...men().men.filter(one => one !== man).map(one => { const wide = Math.max(...ballsOf(one.look).map(({ across }) => across / 2)) * one.s; return { l: one.x - wide, r: one.x + wide, t: one.y + one.balls.at(-1).top * one.s, b: one.y }; })];
  const meets = (l, t, r, b) => all.some(one => one.l < r - 1 && one.r > l + 1 && one.t < b - 1 && one.b > t + 1);
  return { press: desk.regionOf(man) !== null && !meets(top.x - Q + 4, top.y - Q + 4, top.x + Q - 4, top.y + Q - 4), place: man.stack.length > 2 || !meets(x - R, y - R, x + R, y + R), way: man.stack.length > 2 || [-1, 1].some(dir => !meets(Math.min(x, x + dir * 4 * R), y - R, Math.max(x, x + dir * 4 * R), y + R)) };
}
test('while it is built and with it there the uppermost ball takes a press, and a third one has its place and a way to it', async () => {
  let finished = 0;
  for (const rs of [[10, 8, 6], [10, 8], [7, 6], [12, 7]]) for (const who of [['bit'], ['clawd', 'bit'], ['bee']]) {
    // (A bee flies there with a loop at the end.)
    const flies = who[0] === 'bee', man = await big({ rs, ...(flies ? { who, at: [420] } : {}) });
    if (who.length > 1) { desk.world.pass(building.again); await desk.play(100); await desk.lie(); }
    await desk.play(100);
    assert.deepEqual(isClear(man), { press: true, place: true, way: true }, 'before');
    if (!plan(who)) continue;                              // (rather none there)
    let wrong = null, frames = 0;
    const it = await builds(who, () => { frames++; const now = isClear(man); if (!now.press || !now.place || !now.way) wrong ??= { ...now, frames }; });
    assert.deepEqual([wrong, !!it, isClear(man)], [null, true, { press: true, place: true, way: true }], `${rs} by ${who}`);
    if (rs.length > 2) continue;
    finished++;
    await stand(flies ? who : WHO, [60, 120], 'w1:top');
    await desk.holds(man.x + 260 * (it.x < man.x ? 1 : -1), 200, rs.at(-1)); await desk.over(man); desk.mouse.up(); await desk.play(600);
    assert.deepEqual([man.stack.length, men().men.includes(it)], [3, true], `${rs}: a third ball`);
  }
  assert.ok(finished >= 3, `only ${finished} finished builds beside two balls`);
});

// ---------- what a frame brings comes before the head ----------
// In the very frame in which the tiny head is set down, this happens as well.
async function inThatFrame(does, more = {}) {
  const man = await big(more);
  begins(['bit']); await desk.until(site);
  const it = site(), real = it.site;
  let to = null, done = false;
  Object.defineProperty(real, 'sets', { get: () => to, set(value) { to = value; if (value && !done) { done = true; does(man, it); } } });
  await desk.until(() => done, 60 * SECOND);
  await desk.play(1);
  return { man, it };
}
test('a press, a hit, the uppermost ball taken off, a shut or moved window, the thaw: in the frame of the head they come first, and it crumbles', async () => {
  for (const [what, does] of Object.entries({
    'a press': () => { desk.mouse.press({ x: 1000, y: 700 }); },
    'its uppermost ball is taken': man => { desk.mouse.press(desk.top(man)); desk.mouse.to({ x: desk.mouse.at.x + 20, y: desk.mouse.at.y - 20 }); },
    'a hit': man => { hooks.weather.snowmen(); man.turns++; },
    'its window is closed': () => { desk.let([[], OTHER]); },
    'its window is moved': () => { desk.let([[230, 1430, TOP - 40], OTHER]); },
    'a window is put before it': man => { desk.let([WINDOW, OTHER, [man.x - 60, man.x + 60, TOP - 160, TOP - 10]]); },
    'it begins to melt': man => { man.on.thaws = Date.now() - 20 * MINUTE; },
    'the weather is switched off': () => { desk.choose({ kind: 'off' }); },
  })) {
    const { man, it } = await inThatFrame(does);
    await desk.play(48);
    assert.deepEqual([men().men.includes(it), man.stack[0]?.had ?? false], [false, false], what);
  }
  const { man, it } = await inThatFrame(() => {});
  assert.deepEqual([men().men.includes(it), man.stack[0].had, it.n], [true, true, 2], 'nothing');
});

test('once its head is on it is there for itself: whatever becomes of the big one, it gets its dress and stays', async () => {
  for (const [what, does] of Object.entries({
    'a hit': async man => { man.turns++; },
    'its uppermost ball is taken': async man => { man.stack.pop(); man.turns++; },
    'it is gone': async man => { men().men.splice(men().men.indexOf(man), 1); },
  })) {
    const { man, it } = await inThatFrame(() => {});
    await does(man); await desk.play(200);
    assert.ok(it.site, `${what}: it goes on`);
    await desk.until(() => !it.site, 30 * SECOND);
    assert.deepEqual([men().men.includes(it), whole(it)], [true, true], what);
  }
});

// ---------- whether one gets one, and when ----------
test('two of three get one, 40 to 90 seconds after they have settled awake: drawn once for each', async () => {
  let yes = 0; const times = [];
  for (let k = 0; k < 3000; k++) { const seed = (k * 0.61803 + 0.0013) % 1; if (gets(seed)) yes++; times.push(after(seed)); }
  assert.ok(near(yes / 3000, 2 / 3, 0.04), `${yes / 3000}`);
  assert.ok(Math.min(...times) >= 40 * SECOND && Math.max(...times) <= 90 * SECOND && Math.max(...times) - Math.min(...times) > 45 * SECOND);
  for (const seed of [0.147, 0.284, 0.421, 0.558, 0.695, 0.832].filter(gets).slice(0, 3)) {
    const man = await big({ due: false, seed, who: ['bit'] }), low = man.stack[0];
    low.waited = after(seed) - 400;
    await desk.play(200); assert.equal(plan(['bit']), null, 'too early');
    await desk.play(400); assert.ok(plan(['bit']), 'in time');
    // Another ball on it, and it begins anew.
    low.waited = MOST; man.woke = null; await desk.play(20); assert.ok(low.waited < 50, `${low.waited}`);
  }
  await big({ seed: seedFor(false) }); await desk.play(200);
  assert.equal(plan(['bit']), null, 'one of three');
});

test('its own clock is the time it has been awake, with a seed of its own, and nothing that is known of when a gift came', async () => {
  const a = await big({ due: false }), was = a.stack[0].waited;
  await desk.play(3 * SECOND);
  assert.ok(near(a.stack[0].waited - was, 3 * SECOND, 60), `${a.stack[0].waited - was}`);
  a.born = desk.world.now; a.watches = null; await desk.play(20);
  assert.ok(a.stack[0].waited > 3 * SECOND);
  const b = await desk.stack(1100, [9, 7]);
  assert.notEqual(a.stack[0].seed, b.stack[0].seed);
});

test('the one it had is all it gets, also when that falls; one that crumbled can be tried once more, after a while', async () => {
  const man = await big({ who: ['bit'] }); only('none');      // (none of the snowfall's own)
  const it = await builds(['bit']);
  men().men.splice(men().men.indexOf(it), 1);
  desk.world.pass(2 * building.again); await desk.play(100); man.stack[0].waited = MOST; await desk.lie(); await stand(['bit'], [man.x - 130]);
  assert.equal(plan(['bit']), null, 'a second one');
  const other = await big({ who: ['bit'] }); only('none');
  begins(['bit']); await desk.until(site); await desk.play(1500);
  desk.mouse.press({ x: 1000, y: 700 }); await desk.play(40); desk.mouse.up(); desk.mouse.to({ x: 5, y: 5 });
  assert.deepEqual([site(), other.stack[0].had], [null, false]);
  await desk.until(() => idle(['bit']), 10 * SECOND); await desk.play(own.hand + 500); await desk.lie(); await stand(['bit'], [other.x - 130]);
  assert.equal(plan(['bit']), null, 'at once');
  desk.world.pass(building.again); await desk.play(200); await desk.lie(); await stand(['bit'], [other.x - 130]);
  assert.ok(await builds(['bit']), 'after a while');
});

// ---------- its pace ----------
test('it comes in the first moments of a snowfall, too, before any other, and takes neither this snowfall\'s turn nor the order of sizes', async () => {
  await big({ who: ['bit'], due: false });
  desk.world.pass(building.first); await desk.play(100); await desk.lie(); await stand(['bit'], [1200]);
  only('small');
  assert.equal((await builds(['bit']))?.look.size, 'small');

  const man = await big({ who: ['bit'] });
  assert.ok(desk.world.now - (start) < building.first, 'the test is too late');
  assert.ok(await builds(['bit']), 'early');
  await stand(['bit'], [1200]);
  assert.equal(plan(['bit']), null, 'another one, early');
  // The snowfall has its own one still, of any size, as before; only that this waits.
  desk.world.pass(building.first); await desk.play(100); await desk.lie(); await stand(['bit'], [1200]);
  assert.equal(plan(['bit']), null, 'right after it');
  desk.world.pass(building.again); await desk.play(100); await desk.lie(); await stand(['bit'], [1200]);
  only('small', 'tiny');
  begins(['bit']); await desk.until(site);
  assert.deepEqual([site().look.size, site().beside], ['tiny', null], 'small was the last ordinary size');
  assert.ok(man.stack[0].had);
});

test('between two that begin by themselves there is a while when either is one of these: the page\'s activity for one alone, its time for games for two', async () => {
  const later = async (ms, who, at) => { desk.world.pass(ms); await desk.play(100); await desk.lie(); await stand(who, at); };
  for (const activity of ['normal', 'calm']) {
    await big({ who: ['bit'] });
    desk.runtime.setOptions({ activity }); await desk.play(50);
    const pace = activityNow().together;
    assert.ok(await builds(['bit']), activity);
    const next = await desk.stack(1100, [10, 8, 6]); desk.mouse.to({ x: 5, y: 5 }); await desk.play(1500); next.gets = null;
    Object.assign(next.stack[0], { seed: seedFor(true), waited: 0 });
    await later(building.again * pace - 60 * SECOND, ['bit'], [1230]); next.stack[0].waited = MOST;
    assert.equal(plan(['bit']), null, `${activity}: too early`);
    await later(61 * SECOND, ['bit'], [1230]); next.stack[0].waited = MOST;
    assert.ok(plan(['bit']), `${activity}: after ${building.again * pace / MINUTE} minutes`);
  }
});

test('two of them build none by themselves when nobody is to get together', async () => {
  const man = await big();
  desk.runtime.setOptions({ gatherings: 'never' }); await desk.play(50);
  assert.equal((await builds(['clawd', 'bit'])).who.length, 1);
  assert.ok(man.stack[0].had);
});

// ---------- room ----------
test('it counts among the three of the companions\' on a page, and another one of theirs can stand on the same edge where there is room', async () => {
  const man = await big({ who: ['bit'], windows: [[40, 1560, TOP], [20, 180, 200, 400]], x: 500 });
  const it = await builds(['bit']);
  desk.world.pass(building.first + building.again); await desk.play(100); await desk.lie(); await stand(['bit'], [1200]);
  const other = await builds(['bit']);
  assert.ok(other && other.heap === it.heap && men().men.filter(one => !one.own).length === 2, 'the ordinary one beside them');
  // With three of theirs on the page there is no more, and this counts.
  const third = { ...other, look: { ...other.look } }; men().men.push(third);
  const next = await desk.stack(860, [10, 8, 6]); desk.mouse.to({ x: 5, y: 5 }); await desk.play(1500); next.gets = null;
  Object.assign(next.stack[0], { seed: seedFor(true), waited: MOST });
  desk.world.pass(building.again); await desk.play(own.hand + 100); await desk.lie(); next.stack[0].waited = MOST; await stand(['bit'], [990]);
  assert.equal(plan(['bit']), null, 'a fourth');
  men().men.splice(men().men.indexOf(third), 1);
  assert.ok(plan(['bit']), 'a third');
  assert.ok(man);
});

// ---------- only by themselves ----------
test('whoever is asked for one builds as if there were none of the person\'s: a Show me, and one with a ball that nobody took', async () => {
  const man = await big({ who: WHO });
  desk.world.pass(building.first); await desk.play(100); await desk.lie(); await stand(WHO, [1040, 1240]);
  man.stack[0].waited = MOST;
  for (const asked of [true, 'any']) {
    begins(WHO, asked); await desk.until(site);
    const it = site();
    assert.deepEqual([it.beside, it.aside, man.stack[0].had], [null, false, false], `${asked}`);
    await desk.until(() => !it.site, 60 * SECOND); men().men.splice(men().men.indexOf(it), 1); it.heap.stands = null;
    await desk.until(() => idle(WHO), 10 * SECOND); desk.world.pass(building.again); await desk.play(100); await desk.lie(); await stand(WHO, [1040, 1240]); man.stack[0].waited = MOST;
  }
});

test('those who go up there for it have that one in mind the whole way, and give it up when it can\'t be any more', async () => {
  for (const spoils of [false, true]) {
    // Two on the ground, where none lies; and up there is one of the person's own that is to have one.
    const man = await big({ who: WHO }); only('none');
    // (Beside the window, where nothing is over them: under it they would go somewhere else at once.)
    WHO.forEach((id, i) => desk.world.place(id, 'floor', 60 + 80 * i));
    for (let x = S / 2; x < 1600; x += S) hooks.weather.take(FLOOR, x, 99);
    await desk.play(100); man.stack[0].waited = MOST;
    const things = hooks.weather.things(desk.me('bit'));
    assert.ok(things.length, 'nothing to do up there');
    desk.runtime.commands.run(desk.me('bit'), async g => { await things.at(-1)[2](g); });
    // (Beside which one each was begun: once it has its head it stands for itself.)
    const begun = new Map();
    for (let t = 0; t < 40 * SECOND; t += 100) {
      await desk.play(100);
      if (spoils && desk.me('bit').moving) man.stack[0].had = true;
      const it = site();
      if (it && !begun.has(it)) begun.set(it, it.beside);
    }
    assert.deepEqual([...begun.values()].map(big => big === man), spoils ? [] : [true], spoils ? 'beside one that has had its own' : 'none comes of it');
  }
});

test('a pair can build on arrival after its wait, while one builder would still have to wait', async () => {
  const man = await big({ due: false });
  desk.runtime.setOptions({ activity: 'normal', gatherings: 'often' });
  await stand(WHO, [60, 120], 'w1:top');
  const other = await desk.stack(1100, [10, 8, 6]);
  desk.mouse.to({ x: 5, y: 5 }); await desk.play(own.hand + SECOND); await desk.lie();
  other.gets = null; Object.assign(other.stack[0], { seed: seedFor(true), waited: MOST });
  man.stack[0].had = true;
  only('none');
  await stand(['bit'], [1230]);
  const began = desk.world.now;
  // (Once it is done a tiny one no longer knows beside whom it was built.)
  let next = null;
  assert.ok(await builds(['bit'], it => { next ??= it.beside; }));
  assert.equal(next, other);

  desk.world.pass(began + 110 * SECOND - desk.world.now); await desk.play(100); await desk.lie();
  Object.assign(man.stack[0], { had: false, waited: MOST });
  WHO.forEach((id, i) => desk.world.place(id, 'floor', 600 + 200 * i));
  for (let x = S / 2; x < 1600; x += S) hooks.weather.take(FLOOR, x, 99);
  await desk.play(100);
  const offer = hooks.weather.things(desk.me('bit')).at(-1);
  assert.equal(offer?.[3], 2);
  desk.runtime.commands.run(desk.me('bit'), async g => { await offer[2](g); });
  await desk.until(site, 30 * SECOND);
  assert.deepEqual([site().beside, site().who.length], [man, 2]);
  assert.ok(desk.world.now - began < building.again);
});

// ---------- it belongs to the page's weather ----------
test('with another size of the page all of it is gone, and what is known of the last one, too', async () => {
  await big({ who: ['bit'] });
  begins(['bit']); await desk.until(site); await desk.play(1000);
  desk.screen.width = 1500; await desk.play(100);
  assert.deepEqual([men().men.length, site()], [0, null]);
  await desk.until(() => idle(['bit']), 10 * SECOND);
  assert.deepEqual(leftOn(desk.me('bit')), []);
  await stand(['bit'], [60], 'w1:top'); await desk.lie();
  const man = await desk.stack(700, [10, 8, 6]); desk.mouse.to({ x: 5, y: 5 }); await desk.play(1500); man.gets = null;
  Object.assign(man.stack[0], { seed: seedFor(true), waited: MOST }); await desk.play(own.hand + 100); await desk.lie(); await stand(['bit'], [570]);
  assert.ok(plan(['bit']), 'the pause of the page before');
});

test('a pair that starts a child leaves no cooldown on a replacement field', async () => {
  for (const [change, replace] of [['resize', () => { desk.screen.width = 1500; }], ['scale', () => desk.runtime.setOptions({ size: 6 })]]) {
    const man = await big();
    desk.runtime.setOptions({ activity: 'background', gatherings: 'rarely' });
    await desk.play(50);
    begins(WHO); await desk.until(site);
    assert.deepEqual([site().beside, site().who.length], [man, 2], change);
    replace(); await desk.play(100);
    assert.equal(men().men.length, 0, change);
    await desk.until(() => idle(WHO), 10 * SECOND);
    desk.world.pass(building.first); await desk.play(100); await desk.lie();
    await stand(WHO, [600, 900]);
    only('tiny');
    begins(WHO); await desk.until(site);
    assert.deepEqual([site().beside, site().who.length], [null, 2], change);
  }
});

// ---------- paused, and over a gap ----------
test('paused, over a gap and while everybody is held still its time stands still, and nothing begins', async () => {
  const man = await big({ who: ['bit'], due: false }), low = man.stack[0];
  await desk.play(500);
  const was = low.waited;
  desk.runtime.pause(); desk.world.pass(5 * MINUTE); desk.runtime.resume(); await desk.play(64);
  assert.ok(low.waited - was < 300, `paused: ${low.waited - was}`);
  desk.world.pass(3 * MINUTE); await desk.play(64);
  assert.ok(low.waited - was < 500, `a gap: ${low.waited - was}`);
  low.waited = MOST; only('none'); await stand(['bit'], [570]);
  assert.ok(plan(['bit']), 'as it is');
  holdIdle(true); const held = low.waited; await desk.play(SECOND);
  assert.deepEqual([plan(['bit']), low.waited], [null, held], 'held still');
  holdIdle(false); await desk.play(100);
  assert.ok(plan(['bit']));
  // One that comes to life meanwhile begins its time when things move again.
  holdIdle(true);
  await stand(['bit'], [60], 'w1:top');
  const next = await desk.stack(1100, [10, 8, 6]);
  await desk.play(SECOND);
  assert.deepEqual([next.woke, next.stack[0].waited], [-Infinity, 0]);
  holdIdle(false); await desk.play(SECOND);
  assert.ok(near(next.stack[0].waited, SECOND, 60), `${next.stack[0].waited}`);
});

test('after a long gap what is being built is over, as any other', async () => {
  const man = await big({ who: ['bit'] });
  begins(['bit']); await desk.until(site); await desk.play(1500);
  desk.world.pass(5 * SECOND); await desk.play(50);
  assert.deepEqual([site(), child(), man.stack[0].had], [null, null, false]);
});

// ---------- the weather ----------
test('switched off, that is the end of it at once, also when it is on again before the next frame; without the balls it goes on', async () => {
  const man = await big({ who: ['bit'] });
  begins(['bit']); await desk.until(site); await desk.play(1500);
  desk.choose({ kind: 'off' }); desk.snows();
  await desk.world.frame(16);
  assert.deepEqual([site(), child(), man.stack[0]?.had ?? false], [null, null, false]);
  await big({ who: ['bit'] });
  begins(['bit']); await desk.until(site); await desk.play(1500);
  desk.choose({ balls: false }); await desk.play(300);
  assert.ok(site(), 'without the balls');
  await desk.until(() => !site(), 60 * SECOND);
  assert.ok(child() && whole(child()));
});

test('it can begin in the ten minutes after a snowfall, no later, and is made to its end after that', async () => {
  const man = await big({ who: ['bit'] }); only('none');
  // (How long ago it began to snow: that takes five minutes.)
  const ago = async minutes => { desk.choose({ kind: 'snow', often: 'rarely', started: Date.now() - minutes * MINUTE, bottom: true }); await desk.play(500); };
  const isOffered = () => { const things = had => { man.stack[0].had = had; return hooks.weather.things(desk.me('bit')).length; }; return things(true) < things(false); };
  await ago(8); await desk.lie(); man.stack[0].waited = MOST; await stand(['bit'], [man.x - 130]);
  assert.ok(isOffered(), 'three minutes after it');
  begins(['bit']); await desk.until(site); const it = site(); await desk.play(1000);
  await ago(16);
  assert.ok(it.site, 'it goes on');
  await desk.until(() => !it.site, 60 * SECOND);
  assert.deepEqual([whole(it), it.aside, man.stack[0].had], [true, true, true]);
  const next = await big({ who: ['bit'] }); only('none');
  await ago(16); await desk.lie(); next.stack[0].waited = MOST; await stand(['bit'], [next.x - 130]);
  assert.equal(hooks.weather.things(desk.me('bit')).length, 0, 'eleven minutes after it');
});
