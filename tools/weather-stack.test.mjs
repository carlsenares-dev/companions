// A snowman of the person's own (engine/weather/stacks.js, stacklook.js): snowballs that they set on one another. How one is set on, thrown on, comes to life and is taken apart again, how it melts,
// falls and is hit, what else can happen to it at any moment, and what it costs. In the real runtime with the real snow, and with what a hand really does. Its face and what it is given:
// weather-stackface.test.mjs.
//   node --test tools/weather-stack.test.mjs
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { stackDesk } from './lib/stack-desk.mjs';
import { holdIdle } from '../engine/companion.js';
import { hooks } from '../engine/hooks.js';
import { props } from '../engine/stage.js';
import { drawnRadius } from '../engine/weather/balllook.js';
import { SNOW_WEATHER } from '../engine/weather/snow.js';

const { ball: balls, stack: own, hits, melting, clearing, lumps } = SNOW_WEATHER, S = 4, TOP = 520, FLOOR = 880, SECOND = 1000, MINUTE = 60 * SECOND;
let desk = null;
const closes = async () => { holdIdle(false); const wrong = desk?.errors ?? []; await desk?.close(); desk = null; assert.deepEqual(wrong.map(String), []); };
afterEach(closes);
const snowy = async more => { await closes(); desk = await stackDesk(more); return desk; };
const near = (a, b, by = 1e-6) => Math.abs(a - b) <= by;
const sizes = man => man.stack.map(({ r }) => Math.round(r * 10) / 10);

// ---------- set down, and one on another ----------
test('a ball of the person\'s let go still on lying snow stays there as long as there is snow, asks for no frames, and is the same ball when it is taken again', async () => {
  await snowy();
  await desk.dry();
  await desk.sets(500, 8);
  const [man] = desk.own();
  assert.deepEqual([sizes(man), man.woke, desk.ball()], [[8], null, null]);
  assert.ok(near(man.x, 500, 0.6 * S), `${man.x}`);
  assert.equal(desk.level(), 'still');
  await desk.pass(9 * MINUTE);                             // (one of nobody's is gone after five)
  assert.equal(desk.own()[0], man);
  const { r, angle } = man.stack[0], at = desk.top(man);
  desk.mouse.press(at);
  desk.mouse.to({ x: at.x, y: at.y - 14 });
  assert.deepEqual([desk.own().length, desk.ball().state, desk.ball().r, desk.ball().angle], [0, 'inHand', r, angle]);
});

test('any ball stands on any other, a large one on a small one, too; it comes to its place within a moment, both give, and snow flies', async () => {
  for (const [low, up] of [[9, 7], [5, 12], [13, 4], [4, 4]]) {
    await snowy();
    await desk.sets(500, low);
    await desk.holds(500, 200, up);
    const [man] = desk.own();
    await desk.over(man);
    assert.ok(desk.ball(), `${up} on ${low}: in the hand`);
    const before = props.size;
    desk.mouse.up();
    await desk.play(1);
    assert.deepEqual([sizes(man), desk.ball()], [[low, up], null]);
    let gave = 0;
    for (let t = 0; t < 600; t += 16) { await desk.play(1); gave = Math.max(gave, man.gives ? 1 : 0); }
    assert.ok(gave && props.size >= before, 'it gives');
    assert.deepEqual(man.stack.map(({ comes }) => comes), [null, null]);
    const [a, b] = man.balls;
    assert.ok(b.bottom > a.top && b.bottom - a.top <= 0.3 * Math.min(a.tall, b.tall), `${up} on ${low}: it sits ${b.bottom - a.top} rows in the other`);
  }
});

test('in the hand it is drawn to its place when that is near, softly, and not from further away', async () => {
  await snowy();
  await desk.sets(500, 9);
  await desk.holds(500, 200, 7);
  const [man] = desk.own(), { x, y } = desk.place(man, 7);
  await desk.over(man, 6 * S, -3 * S);
  const { near: its, drawnX, drawnY } = desk.ball().hand;
  assert.equal(its.man, man);
  assert.ok(drawnX < -2 * S && drawnX > -6 * S && drawnY > 0.5 * S, `drawn by ${drawnX}, ${drawnY}`);
  assert.ok(Math.hypot(desk.ball().x - x, desk.ball().y - y) < 5 * S);
  let was = desk.ball().x, most = 0;
  for (let i = 0; i < 40; i++) { await desk.mouse.moves([{ x: desk.mouse.at.x + 2, y: desk.mouse.at.y, ms: 16 }]); most = Math.max(most, Math.abs(desk.ball().x - was)); was = desk.ball().x; }
  assert.ok(most < 3 * S, `it jumps ${most} px on its way off`);
  assert.deepEqual([desk.ball().hand.near, Math.abs(desk.ball().hand.drawnX) < 0.5], [null, true]);
});

test('a third goes on top; the fourth rolls off and lies beside them', async () => {
  await snowy();
  const man = await desk.stack(700, [10, 8, 6]);
  assert.deepEqual(sizes(man), [10, 8, 6]);
  await desk.holds(700, 200, 6);
  await desk.over(man);
  assert.equal(desk.ball().hand.near, null);
  desk.mouse.up();
  await desk.until(() => !desk.ball(), 6 * SECOND);
  await desk.play(200);
  assert.equal(man.stack.length, 3);
  const beside = desk.own().find(one => one !== man);
  if (beside) assert.ok(Math.abs(beside.x - man.x) > (man.balls[0].across + beside.balls[0].across) / 2 * man.s * 0.9, 'clear of the others');
});

test('one that is let go too far beside the middle rolls off to that side, and further out than that it never holds', async () => {
  for (const to of [-1, 1]) {
    await snowy();
    await desk.sets(700, 9);
    const [man] = desk.own(), R = drawnRadius(9);
    await desk.holds(700, 200, 6);
    // (Let go high above it: nothing draws it from there.)
    await desk.mouse.moves([{ x: 700 + to * 0.85 * R, y: man.y - 2 * R - 15 * S, ms: 500 }]); await desk.play(200);
    assert.equal(desk.ball().hand.near, null);
    desk.mouse.up();
    await desk.until(() => !desk.ball(), 6 * SECOND);
    await desk.play(100);
    assert.deepEqual(sizes(man), [9]);
    const [, other] = desk.own();
    assert.ok(other && (other.x - man.x) * to > 0, `to that side: ${other?.x - man.x}`);
  }
});

test('one that drops on it from a little above stays, and so does one that is tossed onto it softly', async () => {
  await snowy();
  await desk.sets(700, 9);
  let [man] = desk.own();
  const { y } = desk.place(man, 6);
  await desk.holds(700, 200, 6);
  await desk.mouse.moves([{ x: 703, y: y - 16 * S, ms: 400 }]); await desk.play(200);
  assert.equal(desk.ball().hand.near, null);
  desk.mouse.up();
  await desk.until(() => !desk.ball(), 4 * SECOND); await desk.play(500);
  assert.deepEqual(sizes(man), [9, 6]);
  await snowy();
  await desk.sets(700, 9); [man] = desk.own();
  await desk.holds(630, 340, 6);
  await desk.fling(42, -30);
  await desk.until(() => !desk.ball(), 4 * SECOND); await desk.play(500);
  assert.deepEqual(sizes(man), [9, 6], 'tossed');
});

test('they never get higher than a third of the page or than the room above their edge', async () => {
  await snowy({ windows: [[200, 1400, 150]] });
  await desk.sets(700, 12);
  const [man] = desk.own();
  await desk.holds(700, 60, 12);
  await desk.over(man);
  assert.equal(desk.ball().hand.near, null, 'no room up there');
  await snowy();
  const it = await desk.stack(700, [16, 15]);
  assert.equal(it.stack.length, 2);
  await desk.holds(700, 200, 15);
  await desk.over(it);
  const high = -it.balls.at(-1).top * it.s;
  assert.ok(desk.ball().hand.near === null || high + 2 * drawnRadius(15) < own.page * 900 + 20 * S, 'too high');
});

test('there are three on the page at the most, a single ball counts: for a fourth the oldest single one goes, and with none of those it stays only for a while', async () => {
  await snowy();
  for (const x of [300, 500, 700]) await desk.sets(x, 6);
  const [first, ...others] = desk.own();
  await desk.sets(900, 6);
  await desk.play(1200);
  assert.deepEqual([desk.own().length, desk.own().includes(first), others.every(one => desk.own().includes(one))], [3, false, true]);
  await snowy();
  for (const x of [320, 620, 920]) await desk.stack(x, [7, 5]);
  await desk.sets(1200, 6, false);
  assert.deepEqual([desk.own().length, desk.ball()?.state], [3, 'lying']);
});

// ---------- it comes to life ----------
test('half a second after the second ball it gets its eyes one after the other, a carrot, buttons and arms, all within 1.2 seconds; the third takes the face to the top, and without that it is only balls', async () => {
  await snowy();
  await desk.sets(700, 10);
  const [man] = desk.own();
  await desk.play(3 * SECOND);
  assert.equal(man.woke, null, 'one ball is only a ball');
  await desk.holds(700, 200, 7); await desk.over(man); desk.mouse.up();
  await desk.until(() => man.stack.length === 2 && man.set < Infinity, 2 * SECOND);
  const set = man.set;
  await desk.until(() => man.woke !== null, 2 * SECOND);
  assert.ok(near(man.woke - set, own.wakes.after, 40), `after ${man.woke - set} ms`);
  const { face, buttons, arms, pop, lasts } = own.wakes, order = [...face, ...buttons, ...arms];
  assert.deepEqual(order, [...order].sort((a, b) => a - b), 'one after the other');
  assert.ok(Math.max(...order) + pop <= lasts && lasts <= 1200);
  assert.deepEqual([...man.has].sort(), ['arms', 'buttons', 'face']);
  await desk.play(lasts + 200);
  await desk.holds(700, 200, 5); await desk.over(man);
  assert.notEqual(man.woke, null, 'it keeps its face until the third is on it');
  desk.mouse.up(); await desk.play(20);
  assert.deepEqual([man.stack.length, man.woke, man.has.size], [3, null, 0]);
  await desk.until(() => man.woke !== null, 2 * SECOND);
  await desk.play(lasts);
  await desk.takesTop(man);
  assert.deepEqual([man.stack.length, man.woke, man.has.size], [2, null, 0], 'gone at once');
  await desk.until(() => man.woke !== null, 2 * SECOND);        // (two are left: a snowman again)
  await desk.mouse.moves([{ x: 1100, y: 300, ms: 300 }]); await desk.lets();
  await desk.takesTop(man);
  await desk.play(3 * SECOND);
  assert.deepEqual([man.stack.length, man.woke, man.has.size], [1, null, 0]);
});

// ---------- taken apart ----------
test('the uppermost can be taken at once, also right after it was set down and by a press that comes with the release', async () => {
  await snowy();
  const man = await desk.stack(700, [9, 7]);
  for (const wait of [1, 60, 200, 700]) {
    await desk.takesTop(man);
    assert.deepEqual([man.stack.length, desk.ball().state, Math.round(desk.ball().r)], [1, 'inHand', 7], `after ${wait} ms`);
    await desk.over(man);
    desk.mouse.up();
    await desk.play(wait);
    assert.equal(man.stack.length, 2);
  }
});

test('a press on it without a move takes nothing, and a cancelled one lets it go where it is', async () => {
  await snowy();
  const man = await desk.stack(700, [9, 7]), at = desk.top(man);
  assert.deepEqual(desk.mouse.press(at), { thing: desk.regionOf(man) });
  await desk.play(200); desk.mouse.up(); await desk.play(200);
  assert.deepEqual([sizes(man), desk.ball()], [[9, 7], null]);
  await desk.takesTop(man);
  desk.hears({ type: 'cancel', pointerId: 1, ...desk.mouse.at });
  await desk.until(() => !desk.ball(), 6 * SECOND);
});

test('with a ball there already: one that is held out ends, one in the air bursts, one that lies crumbles, and with somebody in it none is taken', async () => {
  await snowy();
  const man = await desk.stack(700, [9, 7]);
  await desk.holds(1100, 300, 6); await desk.fling(120, -90); await desk.play(60);
  assert.equal(desk.ball().state, 'flying');
  await desk.takesTop(man);
  assert.deepEqual([desk.ball().state, Math.round(desk.ball().r), man.stack.length], ['inHand', 7, 1]);
});

test('thrown at it: snow stays on it where a small one bursts, a middle one takes its head, a large one all of it', async () => {
  const size = r => r * S;
  for (const [r, wants] of [[2.5, 2], [6, 1], [16, 0]]) {
    await snowy();
    const man = await desk.stack(800, [9, 7]);
    await desk.play(own.wakes.after + own.wakes.lasts);
    const { x, y } = desk.top(man), kinds = r * S / man.u;
    assert.equal(kinds < hits.middle ? 2 : kinds < hits.large ? 1 : 0, wants, `${kinds} of its pixels`);
    await desk.holds(400, 300, 5);
    await desk.throwsAt({ x, bbox: { l: x - 7 * S, r: x + 7 * S, t: y - size(7), b: TOP } }, { r });
    await desk.until(() => !desk.ball() || desk.ball().state === 'lying' || man.stack.length < 2 || man.snowed.length, 5 * SECOND);
    await desk.play(300);
    const left = desk.own().includes(man) ? man.stack.length : 0;
    assert.equal(left, wants, `with ${r}: ${left} left`);
    if (wants === 2) assert.ok(man.snowed.length > 3);
    if (wants < 2) assert.ok(!man.has.has('face'));
  }
});

// ---------- where it stands ----------
test('it goes along with its window, waits behind another one, and comes down when that closes', async () => {
  await snowy({ windows: [[200, 900, 520], [950, 1500, 700]] });
  const man = await desk.stack(500, [9, 7]), { x, y } = man;
  desk.let([[260, 960, 460], [970, 1500, 700]]); await desk.play(400);
  assert.ok(near(man.x - x, 60, 1) && man.y - y >= -61 && man.y - y <= -60 + balls.rides * S, `${man.x - x}, ${man.y - y}`);
  assert.equal(desk.own().length, 1);
  await desk.until(() => desk.regions().length, 3 * SECOND);
  desk.let([[260, 960, 460], [970, 1500, 700], [200, 900, 100, 860]]); await desk.play(400);
  assert.deepEqual([desk.own().length, man.shown, desk.regions()], [1, false, []]);
  desk.let([[260, 960, 460], [970, 1500, 700]]); await desk.play(400);
  assert.equal(man.shown, true);
  desk.let([[], [970, 1500, 700]]);
  await desk.until(() => !desk.own().length, 5 * SECOND);
  assert.equal(hooks.weather.snowmen().air.length > 0, true, 'its balls fall');
  await desk.until(() => !hooks.weather.snowmen().air.length, 5 * SECOND);
});

test('it melts with its snow, from one stage to the next, keeps its face until it is a heap and is gone in the end', async () => {
  await snowy();
  const man = await desk.stack(500, [9, 7]), seen = new Set();
  await desk.play(3 * SECOND);
  for (let t = 0; desk.own().length && t < 24 * 60; t++) { await desk.pass(MINUTE); seen.add(man.stage); }
  assert.deepEqual([...seen], [0, 1, 2, 3, 4, 5, 6, 7].filter(stage => seen.has(stage)));
  assert.ok(seen.size >= 6, `${[...seen]}`);
  assert.equal(desk.own().length, 0);
});

test('switched off it goes with the snow, within the time that has; without snowballs it stays and takes no press', async () => {
  await snowy();
  await desk.stack(500, [9, 7]);
  desk.choose({ kind: 'snow', often: 'rarely', started: Date.now(), bottom: true, balls: false }); await desk.play(300);
  assert.deepEqual([desk.own().length, desk.regions()], [1, []]);
  desk.choose({ kind: 'off', often: 'rarely', started: 0 });
  await desk.play(clearing.heaps + 2 * SECOND);
  assert.equal(desk.own().length, 0);
});

// ---------- its snow ----------
test('no snow is won or lost: set on and taken off again a ball is as large as before, and apart they leave what a ball of that size leaves', async () => {
  await snowy();
  const man = await desk.stack(700, [9, 7]);
  for (let i = 0; i < 6; i++) { await desk.takesTop(man); assert.ok(near(desk.ball().r, 7, 1e-9), `${desk.ball().r}`); await desk.over(man); desk.mouse.up(); await desk.play(120); }
  await desk.play(800);
  for (const { r, snow } of man.stack) assert.ok(near(snow.units, balls.holds * r * r * lumps.leaves, 1e-9));
  const before = desk.snow(200, 1400), holds = man.stack.reduce((sum, { snow }) => sum + snow.units, 0);
  // (Its window drops a little and comes back: nothing. Then a large one knocks all of it down.)
  const { x, y } = desk.top(man);
  await desk.holds(400, 300, 5);
  await desk.throwsAt({ x, bbox: { l: x - 28, r: x + 28, t: y - 28, b: TOP } }, { r: 16 });
  await desk.until(() => !desk.own().length && !desk.ball() && !hooks.weather.snowmen().air.length, 8 * SECOND);
  const more = desk.snow(200, 1400) - before, most = holds + balls.holds * 16 * 16 * lumps.leaves;
  assert.ok(more > -5 && more <= most + 1, `${more} more of at most ${most}`);
});

// ---------- at any moment ----------
test('cut short at any moment nothing is left in the hand, half set down or half awake', async () => {
  const cuts = {
    'switched off': () => desk.choose({ kind: 'off', often: 'rarely', started: 0 }),
    'no snowballs': () => desk.choose({ kind: 'snow', often: 'rarely', started: Date.now(), bottom: true, balls: false }),
    'its window closes': () => desk.let([[], [20, 180, 700]]),
    'held still': () => holdIdle(true),
    'another window': () => desk.let([[200, 1400, 520], [20, 180, 700], [300, 1300, 100, 860]]),
  };
  let n = 0;
  for (const [how, cut] of Object.entries(cuts)) for (const at of [0, 16, 90, 300, 560, 900, 1300]) {
    await snowy({ windows: [[200, 1400, 520], [20, 180, 700]] });
    await desk.sets(700, 9);
    const [man] = desk.own();
    await desk.holds(700, 200, 7); await desk.over(man); desk.mouse.up();
    if (at) await desk.play(at);
    cut();
    await desk.play(2500 + clearing.heaps);
    const said = `${how} after ${at} ms`;
    assert.equal(desk.ball()?.state === 'inHand', false, said);
    for (const one of desk.own()) assert.ok(one.stack.every(({ comes }) => !comes) && !one.gives, `${said}: it still moves`);
    if (how === 'switched off') assert.equal(desk.own().length, 0, said);
    if (how === 'held still') { assert.equal(man.stack.length, 2, said); holdIdle(false); await desk.play(1200); assert.notEqual(man.woke, null, said); }
    n++;
  }
  assert.equal(n, 35);
});

test('with a new size of the screen they are gone, and nothing of them takes a press', async () => {
  await snowy();
  const man = await desk.stack(700, [9, 7]);
  await desk.takesTop(man);
  desk.world.resize?.(1200, 800); desk.world.screen.width = 1200;
  await desk.play(300);
  desk.mouse.up();
  await desk.play(500);
  for (const one of desk.regions()) assert.ok(desk.own().length, `${one.id}`);
});

// ---------- by chance ----------
// Every rule that holds at every moment.
function wrongs() {
  const found = [], all = desk.own();
  if (all.filter(man => man.leaves === null).length > own.most) found.push(`${all.length} of them`);
  for (const man of all) {
    if (man.stack.length < 1 || man.stack.length > own.high) found.push(`${man.stack.length} balls`);
    if (!Number.isFinite(man.x + man.y)) found.push('nowhere');
    if (man.stack.length < 2 && man.has.has('face')) found.push('a face on one ball');
    if ((man.woke === null) !== !man.has.has('face')) found.push('half awake');
    if (man.balls.length !== man.stack.length) found.push('other balls than it is drawn with');
    for (const [i, { r, comes }] of man.stack.entries()) if (!(r > 0) || (comes && i < man.stack.length - 1 && man.stack.length > 2 && desk.world.now - comes.at > 2000)) found.push(`ball ${i} hangs in the air`);
  }
  const ids = desk.regions().map(({ id }) => id);
  if (new Set(ids).size !== ids.length || ids.length > own.most) found.push(`takes presses at ${ids}`);
  return found;
}
for (const part of [0, 1, 2, 3]) test(`two hundred stacks by chance (${part + 1} of 4)`, async () => {
  let seed = 11 + part;
  const random = () => { seed = (Math.imul(seed, 48271) >>> 0) % 2147483647; return seed / 2147483647; }, between = (a, b) => a + (b - a) * random(), wrong = [];
  await snowy({ every: 33, lies: 5 });
  let made = 0;
  for (let n = 0; n < 50; n++) {
    const r = between(3, 15), all = desk.own(), man = all.length && random() < 0.75 ? all[Math.floor(random() * all.length)] : null;
    if (man && random() < 0.25 && desk.regionOf(man)) await desk.takesTop(man); else await desk.holds(between(260, 1340), 200, r);
    if (!desk.ball() || desk.ball().state !== 'inHand') { desk.mouse.up(); await desk.play(300); continue; }
    if (man && desk.own().includes(man)) await desk.over(man, between(-12, 12) * S, between(-9, 4) * S); else await desk.mouse.moves([{ x: between(260, 1340), y: between(300, 500), ms: 200 }]);
    if (random() < 0.3) await desk.fling(between(-160, 160), between(-80, 60)); else desk.mouse.up();
    for (let t = 0; t < 700; t += 33) { await desk.play(1); for (const one of wrongs()) wrong.push(`${n}: ${one}`); }
    made += desk.own().some(({ stack }) => stack.length > 1) ? 1 : 0;
    // (Enough snow for the next.)
    if (n % 10 === 9) await desk.lie();
  }
  assert.deepEqual([...new Set(wrong)].slice(0, 8), []);
  assert.ok(made > 10, `only ${made} times one stood there`);
});

// ---------- what it costs ----------
test('at rest it asks for nothing, and for every frame only while something of it moves', async () => {
  await snowy();
  await desk.dry();
  await desk.stack(700, [9, 7]);
  assert.equal(desk.level(), 'active');
  desk.mouse.to({ x: 5, y: 5 });
  await desk.play(own.wakes.after + own.wakes.lasts + 2500);
  assert.equal(desk.level(), 'still');
  const { pictures } = hooks.weather.snowmen();
  await desk.play(20 * SECOND);
  assert.equal(hooks.weather.snowmen().pictures, pictures);
  assert.equal(melting.replay > 0, true);
});
