// The snowball a person takes from a companion, rolls bigger and throws (engine/weather/ball.js, offers.js): in the real runtime with its own things
// that can be grabbed, the real snow and a mouse that moves between the frames. tools/soak/ball.mjs lets it all go on for hours.
//   node --test tools/weather-ball.test.mjs
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { snowballDesk } from './lib/snowball-desk.mjs';
import { ids, designs } from './lib/live.mjs';
import { SPARKS } from '../engine/abilities/gilded.js';
import { armsKind } from '../engine/arms.js';
import { toLab } from '../engine/color.js';
import { bodyHere, holdIdle, pointOf, spanOf } from '../engine/companion.js';
import { env } from '../engine/core.js';
import { hooks } from '../engine/hooks.js';
import { distanceTo } from '../engine/pointer.js';
import { props } from '../engine/stage.js';
import { drawnRadius, markSquares, onPixels, roundOf } from '../engine/weather/balllook.js';
import { SNOW_WEATHER } from '../engine/weather/snow.js';
import * as world from '../engine/world.js';
import { ownIdle } from '../engine/catalog.js';
import { doing } from '../engine/records.js';

const { ball: own, offers } = SNOW_WEATHER, S = 4, TOP = 520, FLOOR = 880, SECOND = 1000, MINUTE = 60 * SECOND;
let desk = null;
afterEach(async () => {
  holdIdle(false);
  const wrong = desk?.errors ?? [];
  await desk?.close(); desk = null;
  assert.deepEqual(wrong.map(String), []);
});

// A desktop on which one of the person's lies already, rubbed out of the snow, once it has snowed for so long (`after`). Bit stands there and does nothing.
async function withBall({ after = 0, ...more } = {}) {
  desk = await snowballDesk(['bit'], { every: 50, ...more });
  desk.world.place('bit', more.at?.[0] ?? 'w0:top', more.at?.[1] ?? 300);
  await desk.play(after);
  await desk.aBall();
  desk.every = 16;
  return desk;
}
const ball = () => desk.one();
// (Let go on lying snow it is a snowman of one ball: tools/weather-stack.test.mjs.)
const GRABS = /^snow(ball|man-1)$/;
const R = () => ball().r * S;
// The squares a ball so many units across is drawn on.
const squaresOf = across => Array.from({ length: across * across }, (_, i) => [i % across, Math.floor(i / across)]).filter(([c, r]) => roundOf(across)(c, r));
// In the hand, up in the air at a point, at rest; made to be so large.
async function inHand(x, y, r) {
  assert.deepEqual(await desk.grab(), { thing: 'snowball' });
  await desk.mouse.moves([{ x: desk.mouse.at.x, y: 200, ms: 160 }]);
  if (r) ball().r = r;                                   // (out of the snow by now, of which it takes some)
  await desk.mouse.moves([{ x, y: 200, ms: 400 }, { x, y, ms: 240 }]);
  await desk.play(160);
}
// Let go at that speed (units a second).
async function fling(vx, vy) {
  const { x, y } = desk.mouse.at, part = own.throws.over / SECOND * S;
  await desk.mouse.moves([{ x: x + vx * part, y: y + vy * part, ms: own.throws.over }]);
  desk.mouse.up();
}
// Every place it is at, a frame at a time, until it lies or is gone.
async function follow(most = 20 * SECOND) {
  const way = [];
  for (const end = desk.world.now + most; ball() && !(ball().state === 'lying' && !ball().going) && desk.world.now < end;) { await desk.play(1); if (ball()) way.push({ state: ball().state, x: ball().x, y: ball().y, r: ball().r, angle: ball().angle }); }
  return way;
}

// ---------- in the hand ----------
test('it hangs at the pointer where it was taken, without a frame in between, and stays between the sides, above the floor and with its middle on the screen', async () => {
  await withBall();
  const at = { x: ball().x + 6, y: ball().y - 5 };
  assert.deepEqual(desk.mouse.press(at), { thing: 'snowball' });
  await desk.mouse.moves([{ x: 700, y: 300, ms: 200 }]);
  await desk.play(200);                                  // (it comes up out of the snow as gently as it lay in it)
  assert.ok(Math.abs(ball().x - 694) < 0.01 && Math.abs(ball().y - 305) < 0.01, `${ball().x}, ${ball().y}`);
  assert.equal(desk.boxes().length, 3, 'in the hand it keeps its boxes');
  for (const [x, y, wants] of [[-50, 300, () => [R(), 305]], [1700, 300, () => [1600 - R(), 305]], [800, -40, () => [794, 0]], [1500, 990, () => [1494, FLOOR - R()]]]) {
    desk.mouse.to({ x, y });
    await desk.play(300);
    assert.deepEqual([ball().x, ball().y].map(Math.round), wants().map(Math.round), `the pointer at ${x}, ${y}`);
  }
});

test('through the snow it takes what lies there, grows by exactly that, turns as far as it rolled and takes nothing more once it is full', async () => {
  await withBall();
  await inHand(500, 400);
  const before = desk.snow(440, 680), r0 = ball().r;
  const y = TOP - R() + 8;
  await desk.mouse.moves([{ x: 500, y, ms: 160 }]);
  const angle = ball().angle, from = ball().x;
  await desk.mouse.moves([{ x: 600, y, ms: 400 }]);
  await desk.play(1);
  const took = before - desk.snow(440, 680);
  assert.ok(took > 40, `it took ${took}`);
  assert.ok(Math.abs(ball().r - Math.sqrt(r0 ** 2 + own.gains * took)) < 0.05, `${ball().r} units after ${took} of snow`);
  assert.ok(ball().angle - angle > (ball().x - from) / (ball().r * S) - 0.01 && ball().angle - angle < (ball().x - from) / (r0 * S), `turned by ${ball().angle - angle}`);
  assert.ok(Math.abs(ball().y + R() - TOP) < 0.01, 'on the edge');
  assert.ok(desk.depth(550) <= 1 && desk.depth(900) > 2, `the groove: ${desk.depth(550)}, beside it ${desk.depth(900)}`);
  ball().r = own.most.window;
  const lies = desk.snow(880, 1380);
  await desk.mouse.moves([{ x: 1300, y: TOP - 20, ms: 1600 }]);
  assert.equal(ball().r, own.most.window);
  assert.ok(desk.snow(880, 1380) >= lies, 'a full one leaves the snow where it is');
});

test('however large it grows, it stays on the edge it rolls along; pushed further down it still takes the snow it covers', async () => {
  await withBall({ lies: 2 });
  await inHand(300, 400);
  await desk.mouse.moves([{ x: 300, y: TOP - R() + 8, ms: 160 }, { x: 1300, y: TOP - R() + 8, ms: 3000 }]);
  assert.ok(ball().r > 10 && ball().r < own.most.window, `${ball().r}`);
  assert.ok(Math.abs(ball().y + R() - TOP) < 0.01, `${ball().y + R() - TOP} px under the edge`);
  for (let x = 340; x < 1280; x += 20) assert.ok(desk.depth(x) <= 1, `${desk.depth(x)} units left at ${x}`);
  await desk.close();
  await withBall();
  await inHand(500, 400, 9);
  await desk.mouse.moves([{ x: 500, y: TOP - 8, ms: 48 }]); await desk.play(300);
  const { angle } = ball(), before = desk.snow(560, 800);
  assert.ok(ball().y + R() > TOP + 4 * S, 'it has slipped past the edge');
  await desk.mouse.moves([{ x: 800, y: TOP - 8, ms: 800 }]);
  assert.ok(desk.snow(560, 760) < 0.3 * before && ball().angle > angle + 5);
});

test('it doesn\'t turn while the host holds everybody still, and does under the system\'s own setting for less motion', async () => {
  globalThis.matchMedia = () => ({ matches: true });
  try { await withBall(); } finally { delete globalThis.matchMedia; }
  await inHand(500, TOP - 20);
  const { angle } = ball();
  await desk.mouse.moves([{ x: 600, y: TOP - 20, ms: 300 }]);
  assert.ok(ball().angle > angle + 1);
  holdIdle(true);
  const held = ball().angle;
  await desk.mouse.moves([{ x: 700, y: TOP - 20, ms: 300 }]);
  await fling(200, -50);
  await desk.play(200);
  assert.equal(ball().angle, held);
});

test('an edge with snow holds it up until the hand is well below, then it slips past and hangs at the pointer again', async () => {
  await withBall();
  await inHand(600, 400);
  const { r } = ball();
  await desk.mouse.moves([{ x: 600, y: TOP - R() + (own.gives - 1) * S, ms: 300 }]);
  await desk.play(100);
  assert.ok(Math.abs(ball().y + R() - TOP) < 0.01);
  desk.mouse.to({ x: 600, y: TOP + 40 });
  const jumps = [];
  for (let k = 0; k < 25; k++) { const { y } = ball(); await desk.play(1); jumps.push(ball().y - y); }
  assert.ok(Math.max(...jumps) < 30, `it doesn't jump: ${Math.max(...jumps)}`);
  assert.ok(Math.abs(ball().y - (TOP + 40)) < 0.6 + (ball().r - r) * S, `${ball().y}`);     // (it grew upwards meanwhile)
});

// ---------- thrown ----------
// Bit in the way of a flat, quick throw. What it was asked, and where the ball was then.
async function throwAtBit(every, answer = 'yes', windows) {
  const asked = [];
  await withBall({ at: ['w0:top', 1000], windows: windows ?? [[200, 1400, TOP]], host: { hittable: me => { asked.push({ id: me.design.id, x: ball().x, y: ball().y }); return answer; } } });
  await inHand(500, TOP - 70);
  desk.every = every;
  await fling(440, 0);
  const way = await follow();
  return { asked, way };
}
test('a throw meets whoever is between two frames, once, and the same way whether frames come every 16 or every 100 ms', async () => {
  const [often, seldom] = [await throwAtBit(16), (await desk.close(), await throwAtBit(100))];
  assert.equal(often.asked.length, 1);
  assert.deepEqual(seldom.asked, often.asked);
  assert.equal(ball(), null, 'it burst there');
  const { bbox } = desk.me('bit');
  assert.ok(seldom.way.every(({ x }) => x < bbox.l - 20) && often.asked[0].x < bbox.l && often.asked[0].x > bbox.l - 40, 'no frame came while it touched Bit');
});

test('somebody it can\'t hit now doesn\'t stop it, and is asked only once', async () => {
  const { asked, way } = await throwAtBit(16, 'no');
  assert.equal(asked.length, 1);
  assert.ok(Math.max(...way.map(({ x }) => x)) > 1060, 'it flew on');
});

// (A middle one: weather-caught.test.mjs.)
test('thrown at somebody, a small one makes it flinch and sticks to it', async () => {
  await withBall({ at: ['w0:top', 1000] });
  await inHand(500, TOP - 70, own.size);
  const me = desk.me('bit'), from = me.gen;
  let tilt = 0;
  await fling(440, 0);
  await desk.until(() => !ball());
  assert.ok(me.gen > from && !me.idle, 'it takes notice at once');
  assert.ok([...props].some(o => o.kind === 'specks'), 'snow of it sticks to it');
  for (let k = 0; k < 40; k++) { await desk.play(16); tilt = Math.max(tilt, Math.abs(me.rot)); }
  assert.ok(tilt > 0.1 && tilt < 0.6, `turned by ${tilt}`);
  await desk.play(12 * SECOND);
  assert.deepEqual([me.rot, me.jump, me.sink, me.alpha, me.moving, [...props].some(o => o.kind === 'specks')], [0, 0, 0, 1, false, false], 'and is itself again');
});

test('a large one rolls to the same place whether frames come every 16 or every 100 ms', async () => {
  const ends = [];
  for (const every of [16, 100]) {
    await desk?.close();
    await withBall({ at: ['floor', 100] });
    await inHand(500, TOP - 80, 8);
    desk.every = every;
    await fling(250, 0);
    await follow();
    ends.push(ball().x);
  }
  assert.ok(ends[0] > 700, `it rolled to ${ends[0]}`);
  assert.ok(Math.abs(ends[1] - ends[0]) < 2, `${ends}`);
});

test('a window that rises in front of the edge below is a wall, before anybody behind it', async () => {
  const { asked, way } = await throwAtBit(16, 'yes', [[200, 1400, TOP], [700, 860, 300]]);
  assert.deepEqual(asked, []);
  assert.equal(ball(), null);
  const last = way.at(-1);
  assert.ok(last.x > 640 && last.x <= 700 - 4 * S + 0.1, `burst at ${last.x}`);
});

test('past any other window it flies, in front of it', async () => {
  await withBall({ windows: [[200, 600, TOP], [900, 1300, 200, 700]] });
  await inHand(500, 450);
  await fling(440, -100);
  const way = await follow();
  assert.ok(Math.max(...way.map(({ x }) => x)) > 1300, `as far as ${Math.max(...way.map(({ x }) => x))}`);
});

test('on its way down it stops at what it touches first: the snow of a lower edge that reaches above a higher one', async () => {
  await withBall({ windows: [[200, 1400, TOP], [600, 1000, TOP + 4]] });
  for (let x = 702; x < 900; x += S) desk.take(x, 9);
  await inHand(800, 440);
  desk.mouse.up();
  await follow();
  assert.equal(ball().on.heap.owner, 'w1');
  assert.ok(ball().y + R() < TOP + 1, 'it lies on that snow, not below the higher edge');
});

test('a small one bursts where it comes down and leaves some of its snow, a larger one rolls on, and after a long fall that bursts, too', async () => {
  await withBall({ at: ['floor', 100] });
  for (let x = 602; x < 1100; x += S) desk.take(x, 2);
  await inHand(700, TOP - 60);
  const before = desk.snow(600, 1100);
  await fling(150, 0);
  assert.ok((await follow()).every(({ state }) => state === 'flying'));
  assert.equal(ball(), null);
  assert.ok(desk.snow(600, 1100) > before + 8, `${before} units, then ${desk.snow(600, 1100)}`);
  for (const [up, end] of [[60, 'lying'], [own.breaks * S + 60, undefined]]) {
    await desk.close();
    await withBall({ at: ['floor', 100] });
    await inHand(500, TOP - 8 * S - up, 8);
    await fling(150, 0);
    const way = await follow();
    assert.equal(ball()?.state, end, `from ${up} px`);
    assert.equal(way.some(({ state }) => state === 'rolling'), end === 'lying');
  }
});

test('where no snow may lie at the bottom a ball still does: put down, dropped from low or rolling out, bare as it is there; it can be taken again, takes no snow, and melts in the end', async () => {
  await withBall({ at: ['floor', 100] });
  await inHand(1500, 300, 7);
  desk.snows({ bottom: false });
  await desk.play(12 * SECOND);
  const bare = () => { for (let x = 2; x < 1600; x += S) assert.equal(hooks.weather.depthAt(world.FLOOR, x), 0, `snow at ${x}`); };
  const lies = how => { assert.equal(ball()?.state, 'lying', how); assert.ok(Math.abs(ball().y + R() - FLOOR) < 0.01, `${how}: its underside at ${ball().y + R()}`); assert.equal(ball().r, 7, how); bare(); };
  bare();
  // Put down; taken again and moved along the floor; dropped from low; thrown along it, it rolls out. (All beside the window, on which there is snow.)
  for (const [how, y, vx] of [['put down', FLOOR + 20, 0], ['rolled along', FLOOR + 20, 0], ['dropped', FLOOR - 7 * S - own.breaks * S / 2, 0], ['rolling out', FLOOR - 7 * S - 40, -200]]) {
    if (ball().state === 'lying') assert.deepEqual(await desk.grab(), { thing: 'snowball' });
    if (how === 'rolled along') await desk.mouse.moves([{ x: 1500, y, ms: 200 }, { x: 700, y, ms: 900 }]);
    else await desk.mouse.moves([{ x: 1500, y: FLOOR + 20, ms: 300 }, { x: 1500, y: 300, ms: 400 }, { x: 1500, y, ms: 400 }]);
    await desk.play(200);
    if (vx) await fling(vx, 0); else desk.mouse.up();
    const way = await follow();
    assert.equal(way.some(({ state }) => state === 'rolling'), vx !== 0, how);
    lies(how);
  }
  await desk.until(() => !ball(), own.lies.other + 5 * SECOND);
  bare();
  assert.deepEqual(desk.left(), [], 'nothing of it is left');
});

test('where no snow may lie at the bottom one that falls from high bursts, as on a window, and leaves nothing', async () => {
  await withBall({ at: ['floor', 100] });
  await inHand(1500, 300, 7);
  desk.snows({ bottom: false });
  await desk.play(12 * SECOND);
  desk.mouse.up();
  assert.ok((await follow()).every(({ state }) => state === 'flying'));
  assert.equal(ball(), null);
  await desk.play(3 * SECOND);
  for (let x = 2; x < 1600; x += S) assert.equal(hooks.weather.depthAt(world.FLOOR, x), 0);
  assert.deepEqual(desk.left(), []);
});

test('a rolling one goes over the end of its window and on below, and bursts at a wall and at the side of the screen', async () => {
  await withBall({ windows: [[200, 1000, TOP], [900, 1500, TOP + 80]], at: ['floor', 100] });
  await inHand(740, TOP - 8 * S - 10, 7);
  await fling(220, 0);
  const way = await follow(), states = way.map(({ state }) => state).filter((state, i, all) => state !== all[i - 1]);
  assert.deepEqual(states, ['flying', 'rolling', 'flying', 'rolling', 'lying']);
  assert.ok(ball().x > 1000 && Math.abs(ball().y + R() - TOP - 80) < 4 * S, `at ${ball().x}, ${ball().y}`);
  for (const [windows, x, up, side, how] of [[[[200, 1400, TOP], [900, 1200, 300]], 700, 10, 900, 'flying'], [[[200, 1600, TOP]], 1400, 10, 1600, 'flying'], [[[200, 1600, TOP]], 1250, 2, 1600, 'rolling']]) {
    await desk.close();
    await withBall({ windows, at: ['floor', 100] });
    await inHand(x, TOP - 7 * S - up, 7);
    await fling(how === 'rolling' ? 300 : 400, 0);
    const last = (await follow()).at(-1);
    assert.equal(ball(), null);
    assert.equal(last.state, how);
    assert.ok(last.x > side - 80 && last.x <= side - 7 * S + 0.1, `burst at ${last.x}, the side is at ${side}`);
  }
});

test('over the top of the screen it comes back', async () => {
  await withBall({ at: ['floor', 100] });
  await inHand(500, 120);
  await fling(60, -400);
  const way = await follow();
  assert.ok(Math.min(...way.map(({ y }) => y)) < -200 && way.at(-1).y > 300);
});

test('let go slowly it drops and lies there, small as it is, and rolled along and let go it rolls on', async () => {
  await withBall();
  await inHand(700, TOP - 60);
  await fling(20, 20);
  await follow();
  assert.equal(ball().state, 'lying');
  assert.ok(Math.abs(ball().x - 700) < 10);
  assert.match((await desk.grab()).thing, GRABS);
  await desk.mouse.moves([{ x: 900, y: TOP - 12, ms: 500 }]);
  desk.mouse.up();
  assert.equal(ball().state, 'rolling');
  const { x } = ball();
  await follow();
  assert.ok(ball().state === 'lying' && ball().x > x + 30, `from ${x} to ${ball().x}`);
});

// ---------- lying ----------
test('it goes along with its window, waits a moment when that closes, and falls when it stays closed; put away with all the others it crumbles', async () => {
  const both = [[200, 1000, TOP], [1100, 1500, 640]];
  await withBall({ windows: both }); await desk.lie(5);
  desk.mouse.to({ x: 20, y: 20 }); await desk.until(() => desk.boxes());
  const { x, y } = ball(), deep = ball().on.units;
  for (const by of [6, 12, 20, 26]) { desk.let([[200 + by, 1000 + by, TOP + by], both[1]]); await desk.play(1); }
  // (The snow under it falls off as the window jerks: then it lies lower.)
  assert.ok(Math.abs(ball().x - x - 26) < 0.01 && Math.abs(ball().y - y - 26 - (deep - ball().on.units) * S) < 0.01, `${ball().x - x}, ${ball().y - y}`);
  await desk.play(700);
  const at = { x: ball().x, y: ball().y }, moved = [[226, 1026, TOP + 26], both[1]];
  // Closed and open again: nothing fell, it neither.
  desk.let([[], both[1]]); await desk.play(100);
  assert.equal(desk.boxes(), null, 'nothing to grab where no window is');
  desk.let(moved); await desk.play(200);
  assert.deepEqual([ball().state, ball().x], ['lying', at.x]);
  assert.ok(desk.boxes());
  desk.let([[], both[1]]); await desk.play(200);
  assert.equal(ball().y, at.y);
  await desk.play(1500);
  assert.equal(ball().state, 'lying');
  assert.ok(ball().y + R() > FLOOR - 8 * S, `it lies at ${ball().y}`);
  await desk.close();
  await withBall({ windows: both }); await desk.lie(5);
  desk.let([[], []]); await desk.play(300);
  assert.equal(ball(), null);
});

test('a window that shakes off all the snow under it keeps it', async () => {
  const other = [1100, 1500, 640];
  await withBall({ windows: [[200, 1000, TOP], other] }); await desk.lie(5);
  desk.mouse.to({ x: 20, y: 20 }); await desk.until(() => desk.boxes());
  const { x } = ball();
  for (const by of [6, 12, 20, 26]) { desk.let([[200 + by, 1000 + by, TOP + by], other]); await desk.play(1); }
  await desk.play(5000);
  assert.deepEqual([ball()?.state, ball()?.on.units], ['lying', 0]);
  assert.ok(Math.abs(ball().x - x - 26) < 0.01 && desk.boxes());
});

test('it falls when a window comes in front of it or its part of the edge is gone', async () => {
  for (const after of [x => [[200, 1400, TOP], [x - 100, x + 200, 400, 860]], x => [[x + 80, 1400, TOP]]]) {
    await desk?.close();
    await withBall({ windows: [[200, 1400, TOP]] });
    desk.let(after(ball().x)); await desk.play(1500);
    assert.ok(ball().state === 'lying' && ball().y > TOP + 100, `${ball().state} at ${ball().y}`);
  }
});

test('nobody\'s click ends up on what is behind it: it has no boxes before it goes by itself, and none on its way', async () => {
  await withBall({ at: ['floor', 100] });
  ball().r = 9; await desk.play(300);
  let boxes = null, was = null;
  const frame = async () => { was = ball() && { x: ball().x, y: ball().y, sunk: ball().sunk }; boxes = desk.boxes(); await desk.play(1); };
  desk.mouse.to({ x: 20, y: 20 });
  await desk.until(() => desk.boxes());
  const t0 = desk.world.now;
  while (ball() && desk.world.now - t0 < 2 * own.lies.big) {
    await frame();
    if (boxes) assert.ok(ball() && Math.abs(ball().x - was.x) < 1 && Math.abs(ball().y - was.y) <= S && !ball().sunk, 'it moved or went under its own boxes');
  }
  const took = desk.world.now - t0;
  assert.equal(ball(), null);
  assert.ok(took > own.lies.big && took < own.lies.big + 1500, `a large one is gone after ${took} ms`);
});

test('a click beside it isn\'t meant for it', async () => {
  desk = await snowballDesk(['bit'], { every: 50 });
  await desk.aBall();
  desk.mouse.to({ x: 5, y: 5 }); await desk.play(200);
  const { x, y } = ball();
  for (let i = 0; i < 48; i++) {
    const turn = i / 48 * 2 * Math.PI, at = { x: x + (R() + 3) * Math.cos(turn), y: y + (R() + 3) * Math.sin(turn) };
    assert.notEqual(desk.mouse.press(at)?.thing, 'snowball', `at ${at.x - x}, ${at.y - y}`);
    desk.mouse.up();
  }
  assert.deepEqual(desk.mouse.press(), { thing: 'snowball' });
});

test('of every size only what is drawn of it takes a click, and most of that', async () => {
  await withBall();
  for (const r of [4, 5.3, 6.1, 8.12, 9.9, 12.3, 16.24]) {
    Object.assign(ball(), { r, lies: desk.world.now });
    await desk.play(2 * SECOND);
    const { x, y } = ball(), half = drawnRadius(r), left = onPixels(x, half) - half, top = onPixels(y, half) - half, across = 2 * half / S;
    const drawn = new Set(squaresOf(across).map(([c, row]) => `${c},${row}`)), boxes = desk.boxes();
    let taken = 0;
    for (let py = Math.floor(top) - 3; py < top + 2 * half + 3; py++) for (let px = Math.floor(left) - 3; px < left + 2 * half + 3; px++) {
      const at = { x: px + 0.5, y: py + 0.5 };
      if (!boxes.some(b => at.x > b.x && at.x < b.x + b.width && at.y > b.y && at.y < b.y + b.height)) continue;
      taken++;
      assert.ok(drawn.has(`${Math.floor((at.x - left) / S)},${Math.floor((at.y - top) / S)}`), `${r} units: ${at.x - x}, ${at.y - y} from its middle`);
    }
    assert.ok(taken > 0.8 * drawn.size * S * S, `${r} units: ${taken} of ${drawn.size * S * S}`);
  }
});

test('in a high hill it lies as deep as whoever stands there, on the edge with a little snow under it, never up on top', async () => {
  await withBall({ lies: 9 });
  await inHand(800, TOP - 20 * S); desk.mouse.up();
  await desk.until(() => ball()?.state === 'lying');
  const under = (TOP - ball().y - R()) / S;
  assert.ok(desk.depth(ball().x) > 6 && under >= 0 && under <= own.rides + 0.01, `${under} units above the edge, in ${desk.depth(ball().x)}`);
});

test('a small one lies there for five minutes and asks for no frames', async () => {
  await withBall({ at: ['floor', 100], after: 30 * SECOND });      // (so that it has stopped snowing by then)
  desk.every = 100;
  const lies = desk.world.now;
  await desk.play(4 * MINUTE);
  assert.equal(ball().state, 'lying');
  while (desk.runtime.inspect.weatherLevel() === 'drift') await desk.play(1000);
  assert.equal(desk.runtime.inspect.weatherLevel(), 'still');
  await desk.until(() => !ball(), 3 * MINUTE);
  assert.ok(Math.abs(desk.world.now - lies - own.lies.other) < 5 * SECOND, `after ${desk.world.now - lies} ms`);
});

test('it sinks away when the snow it lies in is gone', async () => {
  await withBall();
  desk.mouse.to({ x: 20, y: 20 }); await desk.until(() => desk.boxes());
  const { x } = ball();
  for (let at = x - 60; at < x + 60; at += 4) desk.take(at, 100);
  await desk.play(500);
  assert.ok(!desk.boxes() && ball().sunk > 0);
  await desk.play(1000);
  assert.equal(ball(), null);
});

test('it asks for every frame in the hand and in the air, for fewer while it rolls, and for none once it lies', async () => {
  await withBall({ at: ['floor', 100] });
  const level = () => desk.runtime.inspect.weatherLevel(), seen = new Map();
  const look = async () => { await desk.play(1); if (ball()) seen.set(ball().state, (seen.get(ball().state) ?? new Set()).add(level())); };
  await inHand(500, TOP - 8 * S - 30, 8);
  await look();
  await fling(200, 0);
  while (ball().state !== 'lying') await look();
  await desk.play(300);
  assert.deepEqual([[...seen.get('inHand')], [...seen.get('flying')], [...seen.get('rolling')]], [['fast'], ['fast'], ['active']]);
  assert.ok(['drift', 'still'].includes(level()), `lying it asks for ${level()}`);
});

// ---------- taken away ----------
test('paused, it is taken out of the hand and falls once everything goes on', async () => {
  await withBall({ at: ['floor', 100] });
  await inHand(700, 300);
  desk.runtime.pause();
  assert.equal(ball().state, 'flying');
  const { y } = ball();
  await desk.play(500);
  assert.equal(ball().y, y);
  desk.runtime.resume();
  await desk.play(100);
  assert.ok(ball().y > y);
  await follow();
  assert.equal(ball().state, 'lying', 'from however high, it lies there');
  desk.mouse.up();
  assert.equal(ball().state, 'lying');
});

test('switched off it is gone at once, out of the hand and while paused, and off and on again begins without one', async () => {
  await withBall({ at: ['floor', 100] });
  await inHand(700, 300);
  desk.choose({ kind: 'off' });
  desk.choose({ kind: 'snow' });
  desk.mouse.up();
  await desk.play(200);
  assert.equal(ball(), null);
  assert.equal(desk.boxes(), null);
  // Only the snowballs switched off: the snow stays.
  await desk.close();
  await withBall({ at: ['floor', 100] });
  await inHand(700, 300);
  desk.weather.set({ kind: 'snow', often: 'rarely', started: Date.now(), balls: false, bottom: true });
  assert.equal(ball(), null);
  desk.mouse.up();
  await desk.play(90 * SECOND);
  assert.ok(!ball() && desk.depth(700) > 2);
});

test('let go it hears one `up` and no `cancel`, taken away one `cancel` and no `up`, and then the next press gets through', async () => {
  const heard = [];
  const wraps = ({ things }) => ({ things: { ...things, add: thing => { const { down } = thing; if (!thing.counted) Object.assign(thing, { counted: true, down(pt) {
    const hand = down(pt);
    return hand && { move: hand.move, up(at) { heard.push('up'); hand.up(at); }, cancel() { heard.push('cancel'); hand.cancel(); } };
  } }); things.add(thing); } } });
  const ends = [
    ['up', () => desk.mouse.up()],
    ['cancel', () => { desk.runtime.pause(); desk.runtime.resume(); }],
    ['cancel', () => { desk.choose({ kind: 'off' }); }],
    ['cancel', () => { desk.weather.set({ kind: 'snow', often: 'rarely', started: Date.now(), balls: false, bottom: true }); }],
    ['cancel', () => { desk.screen.width = 1500; }],
  ];
  for (const [how, end] of ends) {
    await desk?.close(); heard.length = 0;
    await withBall({ at: ['floor', 100], host: { wraps } });
    await inHand(700, TOP - 60);
    end(); await desk.play(300);
    desk.mouse.up(); await desk.play(300);
    assert.deepEqual(heard, [how], String(end));
    const { l, r, t, b } = desk.me('bit').bbox;
    assert.equal(desk.mouse.press({ x: (l + r) / 2, y: (t + b) / 2 }), 'bit');
    desk.mouse.up();
  }
});

test('with a new size of the screen it is gone, and nothing is left in the hand', async () => {
  await withBall({ at: ['floor', 100] });
  await inHand(700, 300);
  desk.screen.width = 1500;
  await desk.play(100);
  assert.equal(ball(), null);
  desk.mouse.up();
});

// ---------- offers ----------
// Some that live there while it snows. With this seed they have nothing else to do when a ball is due (else it lies down in the snow).
async function withSome(who, { apart = 240, ...more } = {}) {
  desk = await snowballDesk(who, { alive: true, every: 32, seed: 'offers', options: { activity: 'background' }, ...more });
  who.forEach((id, i) => desk.world.place(id, 'w0:top', 420 + i * apart));
  return desk;
}
// The pointer comes to rest beside somebody, so far off.
const restBeside = (id, side = 1, far = 60) => { const { l, r, t, b } = desk.me(id).bbox; desk.mouse.to({ x: side > 0 ? r + far : l - far, y: (t + b) / 2 }); };
const offered = () => ball()?.state === 'offered' && ball().offer.ready && desk.boxes() ? ball() : null;

test('the first of a snowfall is held out once enough snow lies, for a while; one that nobody takes lies nowhere, whoever made it has it for something else; there is one per snowfall', async () => {
  await withSome(['clawd', 'bit', 'fox'], { lies: null });
  const from = desk.world.now;
  await desk.until(offered);
  const { me } = ball().offer.g, since = desk.world.now;
  assert.ok(since - from > 10 * SECOND && since - from < 90 * SECOND, `after ${since - from} ms`);
  await desk.until(() => !ball());
  assert.ok(desk.world.now - since > offers.holds - 500 && desk.world.now - since < offers.holds + 2000);
  assert.ok([...props].some(o => o.gift && o.owner === me), 'it has it now');
  // Nobody beside anybody: no other one, and none that lies there.
  desk.mouse.to({ x: 20, y: 20 });
  for (const end = desk.world.now + 3 * MINUTE; desk.world.now < end; await desk.play(1)) assert.equal(ball(), null);
  assert.equal(hooks.weather.gifts().held, 1);
});

test('none ever rolls together by itself: not with nobody free for it, nor with nobody who may, nor with nobody at the computer', async () => {
  for (const [why, more, may] of [['at Still', { snow: true }, null], ['nobody who may', {}, false], ['nobody at the computer', { host: { idle: () => 6 * MINUTE } }, true]]) {
    if (may === null) desk = await snowballDesk(['clawd', 'bit'], { every: 50 }); else await withSome(['clawd', 'bit'], more);
    if (may === false) for (const id of ['clawd', 'bit']) desk.runtime.setCompanion(id, { does: { weather: false } });
    for (const end = desk.world.now + 150 * SECOND; desk.world.now < end; await desk.play(1)) assert.equal(ball(), null, why);
    await desk.close(); desk = null;
  }
});

test('the first one waits until the person has paused in their work', async () => {
  await withSome(['clawd']);
  for (const end = desk.world.now + 90 * SECOND; desk.world.now < end;) { desk.hears({ type: 'key' }); await desk.play(1000); assert.equal(ball(), null); }
  const from = desk.world.now;
  await desk.until(() => ball(), 60 * SECOND);
  assert.equal(ball().state, 'offered');
  assert.ok(desk.world.now - from >= offers.free - 1000, `after ${desk.world.now - from} ms`);
});

test('switched off for the one that holds it out, it is no longer to be had, and crumbles in its hand', async () => {
  await withSome(['clawd']);
  await desk.until(offered);
  desk.runtime.setCompanion('clawd', { does: { weather: false } });
  await desk.play(1000);
  assert.equal(ball(), null);
  await desk.until(() => ![...props].some(o => o.kind === 'snowball'), 4 * SECOND);
  assert.equal(hooks.weather.gifts().crumbled, 1);
  await desk.play(1000);
  assert.ok(desk.me('clawd').pose.armR === 'side' && desk.me('clawd').pose.armL === 'side');
});

test('a pointer that comes to rest beside one in the snow gets one beside it, never under it; whoever takes it gets the next as soon as they rest there again, thrown away or put down', async () => {
  await withSome(['clawd', 'bit'], { apart: 560 });
  await desk.until(offered);                                  // (the first one)
  const one = ball().offer.g.me.design.id, other = one === 'bit' ? 'clawd' : 'bit';
  await desk.until(() => !ball());
  for (const [id, side] of [[other, 1], [one, -1], [other, -1]]) {
    desk.mouse.to({ x: 60, y: 60 }); await desk.play(500);
    await desk.lie();
    await desk.until(() => desk.me(id).bbox, 10 * SECOND);
    restBeside(id, side);
    const { at } = desk.mouse;
    // (It may be about something else still, and then it is brought back to where it was.)
    const next = async () => { await desk.until(() => { if (offered()) return true; const me = desk.me(id); if (me.idle && !me.moving && Math.abs(me.x - stood) > 2 * S) desk.world.place(id, 'w0:top', stood); return false; }, 60 * SECOND); return ball(); }, stood = desk.me(id).x;
    for (const last of [false, true]) {
      const its = await next(), from = desk.world.now;
      assert.equal(its.offer.g.me.design.id, id);
      const far = Math.hypot(its.x - at.x, its.y - at.y) - R();
      assert.ok(far > 2 * S && far < 50 * S, `${far} px from the pointer`);
      await desk.play(200); desk.mouse.press();
      assert.equal(ball().state, 'inHand');
      await desk.until(() => desk.me(id).jump, 2 * SECOND);     // (glad that somebody wanted it)
      if (side > 0) await fling(200, -60); else desk.mouse.up();
      await desk.until(() => !desk.ball() || desk.ball().state === 'lying');
      if (side < 0) assert.ok(hooks.weather.snowmen().men.some(man => man.own), 'put down it is a snowman of one ball');
      if (last) break;
      desk.mouse.to(at);
      await next();
      assert.ok(desk.world.now - from < 20 * SECOND, `${id}: the next one after ${desk.world.now - from} ms`);
    }
  }
});

test('wherever the pointer rests beside its maker, the ball has room beside it, held out or beside its feet', async () => {
  for (const id of ['clawd', 'bit', 'tux']) for (const [far, up] of [[14, 0], [30, 0], [45, -20], [60, 14], [80, 10]]) {
    await desk?.close();
    await withSome([id], { snow: false });
    await desk.play(12 * SECOND);
    const { r, t, b } = desk.me(id).bbox, at = { x: r + far, y: (t + b) / 2 + up };
    desk.mouse.to(at); desk.snows(); await desk.lie();
    await desk.until(() => ball(), 60 * SECOND);
    assert.equal(ball().state, 'offered', id);
    while (ball()?.state === 'offered') {
      const gap = Math.hypot(ball().x - at.x, ball().y - at.y) - R();
      assert.ok(gap > S, `${id}: ${gap} px from a pointer ${far} px beside it`);
      await desk.play(1);
    }
  }
});

// As long as somebody has a ball: by how many pixels, at the most, it lies in front of anybody else, and on which side of its maker it was in the end.
async function hides() {
  let most = 0, side = 0;
  for (const maker = ball().offer.g.me; ball()?.state === 'offered'; await desk.play(1)) {
    const { x, y } = ball();
    side = Math.sign(x - maker.x);
    for (const me of desk.runtime.inspect.cast) if (me !== maker && me.bbox) { const { l, r, t, b } = me.bbox; most = Math.max(most, Math.min(x + R() - l, r - x + R(), y + R() - t, b - y + R())); }
  }
  return { most, side };
}
const noTricks = id => Object.fromEntries(ownIdle(desk.me(id).design).map(trick => [trick, false]));
// Side by side, so many pixels between one and the next; and the pointer above that one of them.
async function closeTogether(who, gap, over = null) {
  await withSome(who, { snow: false });
  // (Without tricks of their own: whoever does something else just then makes no ball, and another one has to.)
  for (const id of who) desk.runtime.setCompanion(id, { does: noTricks(id) });
  await desk.play(500);
  let x = 420;
  who.forEach((id, i) => { const wide = me => Math.max(...spanOf(me).map(Math.abs)) * me.s, me = desk.me(id); if (i) x += wide(desk.me(who[i - 1])) + gap + wide(me); desk.world.place(id, 'w0:top', x); });
  await desk.play(12 * SECOND);
  if (over) await desk.until(() => desk.me(over).bbox, 10 * SECOND);      // (it may be in small bits just now)
  if (over) { const { l, r, t } = desk.me(over).bbox; desk.mouse.to({ x: (l + r) / 2 + 6, y: t - 60 }); }
  desk.snows(); await desk.lie();
}

test('a ball lies in front of nobody who stands beside its maker: it is on the other side, or somebody else makes it', async () => {
  // Two of them, with the pointer above one, or nowhere: on the free side of whoever makes it.
  // (A little further apart only the one on the ground would be in front of the other.)
  for (const who of [['clawd', 'bit'], ['bit', 'tux'], ['tux', 'clawd']]) for (const gap of [2, 16, 31]) for (const over of [...who, null]) {
    await closeTogether(who, gap, over);
    await desk.until(() => ball(), 60 * SECOND);
    assert.equal(ball().state, 'offered');
    const by = ball().offer.g.me.design.id, its = `${who}, ${gap} px apart, by ${by}`;
    assert.deepEqual(await hides(), { most: 0, side: by === who[0] ? -1 : 1 }, its);
    await desk.close();
  }
  // One with long legs puts it down between those: there only the one it holds out would be in front of the other.
  await closeTogether(['anansi', 'tux'], 10, 'anansi');
  desk.runtime.setCompanion('tux', { does: { ...noTricks('tux'), weather: false } });
  await desk.until(() => ball(), 60 * SECOND);
  assert.equal(ball().offer.g.me.design.id, 'anansi');
  assert.deepEqual(await hides(), { most: 0, side: -1 });
  await desk.close();
  // Three, the pointer above the one in the middle, which has no side for it: one of the others does it. (Whoever is in the middle of
  // something else as it begins can't: the one in the middle makes it only when that is so for both.)
  const three = ['clawd', 'bit', 'tux'], free = id => { const me = desk.me(id); return me.idle && !me.moving && !doing(me); };
  let others = 0;
  const comes = async (first = null, also = () => true) => {
    let could = [], begun = false;
    await desk.until(() => {
      begun ||= three.some(id => doing(desk.me(id))?.id === 'offer');
      if (!begun) could = ['clawd', 'tux'].filter(free);
      return also() && ball() && ball() !== first && ball().state === 'offered';
    }, 90 * SECOND);
    if (ball().offer.g.me.design.id === 'bit') { assert.deepEqual(could, [], 'one of the others could have'); return; }
    others++;
    assert.equal((await hides()).most, 0);
  };
  for (const over of ['bit', null]) {
    await closeTogether(three, 4, over);
    await comes();
    await desk.close();
  }
  // And a later one, for a pointer that comes to rest there.
  await closeTogether(three, 4);
  const stood = three.map(id => [desk.me(id), desk.me(id).x]);
  await desk.until(offered); const first = ball(); await desk.until(() => !ball());
  // (Whoever has gone somewhere else since is brought back.)
  const stand = () => { for (const [me, x] of stood) if (me.idle && !me.moving && Math.abs(me.x - x) > 1) desk.world.place(me.design.id, 'w0:top', x); return stood.every(([me, x]) => Math.abs(me.x - x) <= 1); };
  await desk.until(() => stand() && desk.me('bit').idle && desk.me('bit').bbox);
  const { l, r, t } = desk.me('bit').bbox;
  desk.mouse.to({ x: (l + r) / 2 + 6, y: t - 60 });
  await comes(first, stand);
  assert.ok(others > 0, 'it was the one in the middle each time');
});

test('where none of them has a free side the ball is there all the same', async () => {
  await closeTogether(['clawd', 'bit', 'tux'], 4, 'bit');
  for (const id of ['clawd', 'tux']) desk.runtime.setCompanion(id, { does: { ...noTricks(id), weather: false } });
  await desk.until(() => ball(), 60 * SECOND);
  assert.deepEqual([ball().state, ball().offer.g.me.design.id], ['offered', 'bit']);
});

test('after one that nobody took the next comes 45 seconds later, then after 2 minutes, then after 5, also for a pointer that stays there; and from the start again once one was taken', async () => {
  await withSome(['clawd'], { every: 100 });
  desk.mouse.to({ x: 60, y: 60 });
  const stood = desk.me('clawd').x;
  await desk.until(offered);
  await desk.until(() => !ball());                            // (the first one, with nobody near it: that doesn't count)
  // (It lives there as it likes, and that is a long time: whenever it has gone somewhere else it is put back.)
  const stays = () => { const me = desk.me('clawd'); if (me.idle && !me.moving && (me.sleeping || me.anchor?.rest !== 'stand' || Math.abs(me.x - stood) > 2 * S)) desk.world.place('clawd', 'w0:top', stood); };
  await desk.until(() => desk.me('clawd').idle); desk.world.place('clawd', 'w0:top', stood);
  restBeside('clawd');
  const { at } = desk.mouse;
  // How long after nobody took the one before there is another one. (That one leaves its snow somewhere: new snow comes for the next.)
  const next = async () => { await desk.until(() => !desk.ball(), 60 * SECOND); const from = desk.world.now; await desk.until(() => { stays(); const x = at.x + (desk.world.now % 2000 < 200 ? 1 : 0); if (x !== desk.mouse.at.x) desk.mouse.to({ x, y: at.y }); return desk.ball(); }, 6 * MINUTE); return desk.world.now - from; };
  await desk.until(() => { stays(); return offered(); }, 60 * SECOND);
  for (const [n, ms] of offers.ignored.entries()) {
    await desk.lie();
    const after = await next();
    assert.ok(after > ms - 5 * SECOND && after < ms + 30 * SECOND, `${n + 1} left alone: the next after ${after} ms`);
  }
  assert.deepEqual(offers.ignored, [45 * SECOND, 2 * MINUTE, 5 * MINUTE]);
  await desk.until(offered);
  await desk.grab(); await fling(200, -100); await desk.until(() => !desk.ball());
  await desk.lie();
  desk.mouse.to(at);
  await desk.until(() => { stays(); return offered(); }, 30 * SECOND);
  const after = await next();
  assert.ok(after < offers.ignored[0] + 30 * SECOND, `after ${after} ms`);
});

test('one that is interrupted while it makes one leaves the pointer that rests there without any only for a while', async () => {
  await withSome(['clawd'], { every: 32 });
  await desk.until(offered);
  await desk.grab(); await fling(200, -100); await desk.until(() => !ball());
  restBeside('clawd');
  const me = desk.me('clawd'), makes = () => [...props].some(o => o.kind === 'snowball' && o.owner === me);
  await desk.until(makes, 30 * SECOND);
  desk.runtime.commands.run(me, async () => {});
  await desk.play(500);
  assert.deepEqual([makes(), ball()], [false, null]);
  const from = desk.world.now;
  await desk.until(() => { if (me.idle && !me.moving && Math.abs(me.x - 420) > 2 * S) desk.world.place('clawd', 'w0:top', 420); return ball(); }, 2 * MINUTE);
  assert.ok(desk.world.now - from > offers.ignored[0] - 5 * SECOND, `after ${desk.world.now - from} ms`);
});

test('one that the person made larger and put down isn\'t taken away for another one that is held out', async () => {
  await withSome(['clawd']);
  await desk.until(offered);
  await desk.grab(); await desk.play(100);
  ball().r = 6;
  await desk.mouse.moves([{ x: desk.me('clawd').bbox.r + 60, y: TOP - 60, ms: 300 }]); await desk.play(300);
  desk.mouse.up();
  await desk.until(() => ball().state === 'lying');
  const mine = ball();
  desk.mouse.to({ x: mine.x + 40, y: mine.y - 40 });
  await desk.play(100 * SECOND);
  assert.ok(hooks.weather.snowmen().men.includes(mine.man));
});

test('none is held out beside the pointer while the person works, whatever that is: also typing that the page hears of only as working', async () => {
  let resting = Infinity;
  await withSome(['clawd'], { host: { resting: () => resting } });
  await desk.until(offered);
  await desk.grab(); await fling(200, -100); await desk.until(() => !ball());
  resting = 1000;
  desk.mouse.to({ x: 60, y: 60 }); await desk.play(500);
  restBeside('clawd');
  await desk.play(30 * SECOND);
  assert.equal(ball(), null);
  resting = Infinity;
  await desk.until(offered, 10 * SECOND);
});

test('before it can be taken its maker hops with it, looks at the pointer, and as long as it is held out it twinkles gold, every second', async () => {
  await withSome(['clawd'], { every: 30 });
  const golden = [], { ctx } = env;
  ctx.fillRect = (x, y) => { if (ctx.fillStyle === SPARKS[2] && ball() && Math.hypot(x - ball().x, y - ball().y) < 1.6 * R()) golden.push(desk.world.now); };
  const me = desk.me('clawd');
  desk.mouse.to({ x: 900, y: 440 });
  let high = 0;
  await desk.until(() => { if (ball() && !offered()) high = Math.max(high, me.jump / me.s); assert.ok(!(me.jump && desk.boxes()), 'no click for one that goes up and down'); return offered(); });
  assert.ok(high > 1.5, `it hops ${high} high`);
  assert.equal(me.pose.eyes, Math.sign(900 - me.x) > 0 ? 'right' : 'left');
  const from = desk.world.now;
  golden.length = 0;
  await desk.play(5 * SECOND);
  let last = from, most = 0;
  for (const at of [...golden, desk.world.now]) { most = Math.max(most, at - last); last = at; }
  assert.ok(golden.length && most <= 1000, `${most} ms without`);
  await desk.until(() => !ball());
  const its = () => [...props].find(o => o.gift);
  assert.ok(its());
  ctx.fillRect = (x, y) => { if (ctx.fillStyle === SPARKS[2] && its() && Math.hypot(x - its().x, y - its().y) < 1.6 * offers.clear * 2 * S) golden.push(desk.world.now); };
  golden.length = 0;
  await desk.play(1500);
  assert.equal(golden.length, 0, 'not one that nobody wanted');
});

test('what goes round on it are one to three small lumps at any size, clear of its rim', () => {
  const { colors: { ball: colors }, mounds: { fine } } = SNOW_WEATHER;
  for (let across = 4; across <= 40; across++) {
    const wide = across * fine, marks = markSquares(across, fine, colors), left = new Set(marks.map(([c, r]) => `${c},${r}`)), all = left.size;
    let lumps = 0;
    for (const at of left) {
      lumps++;
      for (const todo = [at]; todo.length;) { const [c, r] = todo.pop().split(',').map(Number); if (left.delete(`${c},${r}`)) for (let i = 0; i < 9; i++) todo.push(`${c - 1 + i % 3},${r - 1 + Math.floor(i / 3)}`); }
    }
    assert.equal(lumps, across < 6 ? 1 : across < 10 ? 2 : 3, `${across} across`);
    assert.ok(all < 0.12 * squaresOf(wide).length, `${across} across: ${all} squares`);
    assert.ok(marks.every(([c, r]) => Math.hypot(c + 0.5 - wide / 2, r + 0.5 - wide / 2) < wide / 2 - 1), `${across} across: on its rim`);
    assert.ok(marks.some(([, , color]) => color === colors.marks.at(-1)), `${across} across: too pale`);
  }
});

test('one that lies there is white like the snow, with a rim that can just be seen on it and on a white window, darker below; where the snow is thin it has a narrow shadow, deep in it none, and none in the hand', async () => {
  const { colors, mounds: { fine } } = SNOW_WEATHER, light = color => toLab(color)[0], [lit, shaded] = colors.ball.rim.map(light);
  assert.ok(light(colors.top) - lit > 0.08 && lit - shaded > 0.05 && shaded > light(colors.rim), `${lit} above and ${shaded} below, on ${light(colors.top)}`);
  await withBall();
  const shades = [], { ctx } = env, seen = async () => { shades.length = 0; await desk.play(1); return shades; };
  ctx.fillRect = (x, y, w, h) => { if (ctx.fillStyle === colors.under && ctx.globalAlpha < 1) shades.push([x, y, w, h]); };
  // (Where it rolled together it took the snow.)
  const low = drawnRadius(ball().r);
  assert.ok(desk.depth(ball().x) < 1 && (await seen()).length === 1);
  const [[x, y, w, h]] = shades;
  assert.ok(x > ball().x - low && x + w < ball().x + low && Math.abs(y + h - (ball().y + low)) <= 1 && h === S / fine, `${shades[0]}, and the ball at ${ball().x}, ${ball().y}`);
  assert.deepEqual(await desk.grab(), { thing: 'snowball' });
  await desk.mouse.moves([{ x: 700, y: 200, ms: 200 }]); await desk.play(200);
  assert.deepEqual(await seen(), [], 'none in the hand');
  await desk.mouse.moves([{ x: 800, y: TOP - 20 * S, ms: 300 }]); await desk.play(200); desk.mouse.up();
  await desk.until(() => ball().state === 'lying'); await desk.play(300);
  const edge = { id: 'w0:top', ownerId: 'w0', geom: () => desk.world.screen.surfaces[0] };
  for (let at = ball().x - 80; at < ball().x + 80; at += S) hooks.weather.put(edge, at, 9);      // (new snow)
  await desk.play(300);
  assert.ok(desk.depth(ball().x) > 2 && ball().state === 'lying');
  assert.deepEqual(await seen(), [], 'none in the snow');
});

test('taken from the paws it is one ball, in the hand, whatever its maker does then; not taken it bursts where it is when the maker is picked up', async () => {
  await withSome(['clawd']);
  await desk.until(offered); await desk.play(200);
  const mine = ball(), { me } = mine.offer.g;
  assert.deepEqual(desk.mouse.press(), { thing: 'snowball' });
  desk.runtime.commands.run(me, async () => {});
  await desk.play(500);
  assert.ok(ball() === mine && mine.state === 'inHand');
  assert.equal(desk.left().length, 0, 'and no other one in its paws');
  desk.mouse.up();
  await desk.close();
  await withSome(['clawd']);
  await desk.until(offered);
  for (let x = ball().x - 40; x <= ball().x + 40; x += S) desk.take(x, 1);      // (so that there is room for it)
  await desk.play(200);
  const its = ball(), { l, r, t, b } = desk.me('clawd').bbox, lay = desk.snow();
  assert.equal(desk.mouse.press({ x: (l + r) / 2, y: (t + b) / 2 }), 'clawd');
  const { units } = its.offer;
  await desk.mouse.moves([{ x: 900, y: 200, ms: 300 }]);
  await desk.play(300);
  assert.equal(ball(), null);
  assert.ok(Math.abs(its.x - (l + r) / 2) < 100, 'where it was held');
  // (It still snows a little meanwhile.)
  assert.ok(units > 0 && desk.snow() - lay > units - 0.001 && desk.snow() - lay < units + 0.3, `${desk.snow() - lay} of ${units} units are there again`);
  desk.mouse.up();
  await desk.play(500);
  assert.equal(desk.me('clawd').pose.armsFront, false);
});

test('one of any size can be drawn, in the hand and lying there: also so small a one that none of its marks shows', async () => {
  let bare = 0;
  for (const r of [0.75, 1, 1.5, 2, 2.5, 3, 4, 7, 20]) {
    await desk?.close();
    desk = await snowballDesk(['bit'], { windows: [[200, 1400, 520]] });
    await desk.aBall(); await desk.grab();
    desk.ball().r = r;
    await desk.mouse.moves([{ x: 900, y: 400 - r * env.S, ms: 60 }]); await desk.play(100);
    if (!markSquares(2 * drawnRadius(r) / env.S, SNOW_WEATHER.mounds.fine, SNOW_WEATHER.colors.ball).length) bare++;
    assert.deepEqual([desk.errors, desk.ball().state], [[], 'inHand'], `${r} units`);
    desk.mouse.up(); await desk.play(1500);
    assert.deepEqual([desk.errors, !!hooks.weather], [[], true], `${r} units, let go`);
  }
  assert.ok(bare, 'one of them has no marks');
});

test('clicked twice, one that lies on a bare edge gives way to what is behind it, and what lies over the windows without being one keeps its presses', async () => {
  desk = await snowballDesk(['bit'], { windows: [[200, 1400, 520], [300, 700, 300, 480]] });
  await desk.aBall(); await desk.grab();
  await desk.mouse.moves([{ x: 500, y: 200, ms: 300 }]);
  for (let c = 300; c < 700; c += 4) desk.take(c, 99, 1);
  await desk.mouse.moves([{ x: 500, y: 300 - R() - 4, ms: 200 }]); await desk.play(200);
  desk.mouse.up();
  await desk.until(() => ball()?.state === 'lying', 3000); await desk.play(300);
  desk.mouse.to({ x: 5, y: 5 }); await desk.play(200);
  assert.ok(desk.boxes());
  const { x, y } = ball();
  desk.screen.over = [{ l: x - 60, t: y - 60, r: x + 60, b: y + 60 }]; await desk.play(1);
  assert.equal(desk.boxes(), null);
  desk.screen.over = []; await desk.play(300);
  const clicks = async () => { const took = desk.mouse.press(ball())?.thing; await desk.play(60); desk.mouse.up(); await desk.play(700); return took; };
  // (Moved in between it is meant itself.)
  await clicks(); desk.mouse.press(ball()); await desk.mouse.moves([{ x: ball().x + 30, y: ball().y - 20, ms: 200 }]); await desk.play(150); desk.mouse.up(); await desk.play(600);
  assert.deepEqual([await clicks(), await clicks(), desk.boxes()], ['snowball', 'snowball', null]);
  assert.equal(ball()?.state, 'lying');
  assert.notEqual(await clicks(), 'snowball');
});

test('only clicked, or held for a while with a hand that is not quite still, it is put down and can be taken again, also with somebody under it by then', async () => {
  for (const [ms, x, y] of [[40, 0, 0], [900, 6, 5], [300, -7, 0]]) {
    const why = `held for ${ms} ms, moved by ${x}, ${y}`, hit = () => [...props].some(p => p.kind === 'specks');
    await desk?.close();
    await withSome(['krampus', 'clawd'], { apart: 400 });
    desk.runtime.setCompanion('clawd', { size: -2, does: { weather: false } });               // (so it is the other one that has it)
    await desk.until(offered); await desk.play(200);
    assert.ok(desk.mouse.press());
    desk.world.place('clawd', 'w0:top', ball().x);
    await desk.mouse.moves([{ x: desk.mouse.at.x + x, y: desk.mouse.at.y + y, ms }]);
    desk.mouse.up();
    await desk.play(1500);
    assert.equal(ball()?.state, 'lying', why);
    assert.equal(hit(), false, why);
    assert.match((await desk.grab()).thing, GRABS, why);
    // Taken somewhere else and let go there, it does hit who is under it.
    desk.world.place('clawd', 'w0:top', 1100);
    await desk.mouse.moves([{ x: 1100, y: 340, ms: 500 }]); await desk.play(200);
    assert.equal(ball().state, 'inHand', why);
    desk.mouse.up();
    await desk.until(() => !ball(), 3 * SECOND);
    assert.ok(hit(), why);
  }
});

test('"Throw it!" is said once a snowfall, only when the host lets it, and never after the person threw one', async () => {
  const said = [];
  for (const due of [false, true]) {
    await desk?.close();
    let done = 0;
    await withSome(['clawd'], { host: { hintDue: () => due && !done, hintDone: () => { done++; } } });
    await desk.until(offered);
    await desk.play(600);
    said.push(desk.speaks());
    if (!due) continue;
    assert.deepEqual(desk.mouse.press(), { thing: 'snowball' });
    await desk.mouse.moves([{ x: 900, y: TOP - 60, ms: 200 }]); await desk.play(200);
    desk.mouse.up();
    assert.equal(done, 0, 'only let go');
    await desk.grab();
    for (let k = 0; k < 2; k++) {
      await desk.mouse.moves([{ x: 900, y: 300, ms: 300 }]); await fling(100, -100);
      assert.equal(done, 1, 'thrown');
      if (k) break;
      await desk.until(() => !ball() || ball().state === 'lying');
      desk.mouse.to({ x: 60, y: 60 }); await desk.play(400);
      restBeside('clawd'); await desk.until(offered, 60 * SECOND); await desk.play(600);
      assert.ok(!desk.speaks());
      desk.mouse.press();
    }
    await desk.until(() => !ball());
    desk.choose({ kind: 'off' }); await desk.play(20 * SECOND);
    desk.snows(); await desk.lie();                           // (another snowfall)
    await desk.until(offered); await desk.play(600);
    assert.ok(!desk.speaks());
  }
  assert.deepEqual(said, [false, true]);
});

test('one that may not, doesn\'t: "In the weather" switched off, or nothing it could grab with on this host', async () => {
  await withSome(['clawd'], { host: { things: undefined } });
  await desk.play(60 * SECOND);
  assert.equal(ball(), null);
  await desk.close();
  await withSome(['clawd']);
  desk.runtime.setCompanion('clawd', { does: { weather: false } });
  await desk.play(2 * MINUTE);
  assert.equal(ball(), null, 'nobody else makes it either');
});

test('held out it hides nobody\'s eyes, also when they look at it and whoever holds it is short with a wide face', async () => {
  for (const id of ['axolotl', 'medusa', 'cthulhu', 'aphrodite', 'leprechaun', 'santa'].filter(who => ids.includes(who))) for (const size of [-2, 0, 2]) {
    await desk?.close();
    await withSome([id]);
    desk.runtime.setCompanion(id, { size });
    const { at, w = 2, h = 3 } = designs[id].body.eyes, me = desk.me(id);
    await desk.until(offered);
    for (let k = 0; k < 20; k++) {
      await desk.play(100);
      if (!offered()) break;
      const glance = { left: -1, right: 1 }[me.pose.eyes] ?? 0;
      for (const [c, r] of at) for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) {
        const eye = pointOf(me, [c + i + glance, r + j]);
        assert.ok(Math.hypot(eye.x - ball().x, eye.y - ball().y) > R(), `${id} at size ${size}, looking ${me.pose.eyes}: ${c + i}, ${r + j} is behind it`);
      }
    }
  }
});

test('every kind of body holds one out where the person can take it, and nothing is left of that on anybody', async () => {
  const some = ['clawd', 'bit', 'cat', 'tux', 'duck', 'docker', 'slonik', 'snail', 'capybara', 'ghost', 'krampus', 'clippy'].filter(id => ids.includes(id));
  assert.ok(some.some(id => armsKind(designs[id].body) === 'none'));
  for (const id of some) {
    await desk?.close();
    await withSome([id]);
    await desk.until(offered);
    const { me } = ball().offer.g;
    assert.ok(distanceTo(me, ball()) < 1.5 * R(), `${id} holds it ${distanceTo(me, ball())} px away`);
    assert.ok(ball().y + R() < TOP + 2 * S && ball().y > me.bbox.t - 2 * R(), `${id}: ${ball().y}`);
    await desk.play(200);
    assert.deepEqual(desk.mouse.press(), { thing: 'snowball' }, id);
    desk.mouse.up();
    await desk.until(() => me.idle);                          // (from then on it does things of its own again)
    const { pose: p } = me, its = p.grip === (designs[id].body.arms?.grip ?? null);     // (Krampus sets off with his switch in his hand at once)
    assert.deepEqual([desk.left().length, its ? null : p.grip, p.armsFront, me.jump, me.rot], [0, null, false, 0, 0], id);
  }
});
