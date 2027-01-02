// The snowball rolled up big (engine/weather/ball.js, hits.js, ride.js): how large it gets, whom it bowls over and whom it takes along inside it, and how that
// ends. In the real runtime with the real snow and a mouse that takes the ball, rolls it and throws it.
//   node --test tools/weather-big.test.mjs
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { snowballDesk } from './lib/snowball-desk.mjs';
import { leftOn } from './lib/left-on.mjs';
import { lowestOf, spin, watchDrawing } from './lib/in-the-ball.mjs';
import { designs, ids } from './lib/live.mjs';
import { block } from './lib/plain-blocks.mjs';
import { env, tick, wait } from '../engine/core.js';
import { holdIdle } from '../engine/companion.js';
import { hooks } from '../engine/hooks.js';
import { props } from '../engine/stage.js';
import { arrive, travelTo } from '../engine/travel.js';
import { FLOOR as GROUND } from '../engine/world.js';
import * as particles from '../engine/particles.js';
import { insideOf, middleOf } from '../engine/weather/inside.js';
import { createBallLook } from '../engine/weather/balllook.js';
import { SNOW_WEATHER } from '../engine/weather/snow.js';

const { ball: own } = SNOW_WEATHER, S = 4, TOP = 520, FLOOR = 880, SECOND = 1000;
let desk = null;
afterEach(async () => {
  holdIdle(false);
  const wrong = desk?.errors ?? [];
  await desk?.close(); desk = null;
  assert.deepEqual(wrong.map(String), []);
});
// (One that the person let go of on lying snow is a snowman of one ball: weather-stack.test.mjs.)
const ball = () => desk.one(), R = (r = ball().r) => r * S;

// A desktop on which a ball lies, and it's in the hand: at rest at a point, made to be so large.
async function inHand(x, y, r = null, { who = ['bit'], at = 'floor', from = 60, ...more } = {}) {
  await desk?.close();
  desk = await snowballDesk(who, { every: 50, lies: 5, ...more });
  who.forEach((id, i) => desk.world.place(id, at, from + 90 * i));
  await desk.aBall();
  desk.every = 16;
  assert.deepEqual(await desk.grab(), { thing: 'snowball' });
  await desk.mouse.moves([{ x: desk.mouse.at.x, y: Math.min(200, y), ms: 160 }]); await desk.play(200);
  if (r) ball().r = r;
  await desk.mouse.moves([{ x, y: Math.min(200, y), ms: 400 }, { x, y, ms: 240 }]);
  await desk.play(160);
}
// All the snow there is on a window, or on the floor (i = 'floor'), between two places.
function snow(from = 0, to = 1600, i = 0) {
  if (i !== 'floor') return desk.snow(from, to, i);
  let sum = 0;
  for (let x = from + 2; x < to; x += S) sum += hooks.weather.depthAt(GROUND, x);
  return sum;
}

// ---------- how large it gets ----------
test('rolled along a window\'s edge it gets 16 units large, on the floor 20, and takes just as much snow as that needs and none after that', async () => {
  for (const [on, y, most] of [[0, TOP, 16], ['floor', FLOOR, 20]]) {
    await inHand(100, 300, most - 6, { windows: [[180, 1560, TOP]], at: 'w0:top', from: 1500 });
    await desk.world.play(5 * 60 * SECOND, 200);         // (it doesn't snow any more)
    assert.equal(ball().r, most - 6);
    const before = snow(0, 1600, on);
    if (on === 'floor') await desk.mouse.moves([{ x: 10, y: 300, ms: 200 }, { x: 10, y: FLOOR - 60, ms: 300 }]);
    // (Never past the window's end: off the edge a grown one comes back to where the hand holds it.)
    const rolls = async () => { for (const x of [1500, on === 0 ? 240 : 100]) await desk.mouse.moves([{ x, y: y - R() + 6, ms: 1500 }]); await desk.play(200); };
    await rolls(); await rolls();
    const took = before - snow(0, 1600, on), needs = (most ** 2 - (most - 6) ** 2) / own.gains;
    assert.equal(+ball().r.toFixed(6), most, `on ${on}`);
    // (Where it rolled over prints, what was pressed down in them counts again.)
    assert.ok(Math.abs(took - needs) < 6, `on ${on} it took ${took}, that is ${needs}`);
    assert.ok(Math.abs(ball().y + R() - y) < 6 * S && ball().y + R() <= y, 'on the snow');
    const lies = snow(0, 1600, on);
    await rolls();
    assert.ok(Math.abs(snow(0, 1600, on) - lies) < 1, 'a full one leaves the snow where it is');
  }
});

test('rolled along the floor with the mouse too low for it, it turns, comes up onto the snow, and rolls on when it is let go', async () => {
  for (const low of [0, 30, 70]) {
    await inHand(300, 300, 20, { from: 1500 });
    await desk.world.play(5 * 60 * SECOND, 200);
    const along = async (x, ms) => { await desk.mouse.moves([{ x, y: FLOOR - R() + low, ms }]); };
    await along(320, 400);
    const { angle } = ball();
    await along(900, 1500);
    const under = FLOOR - ball().y - R();
    assert.ok(ball().angle - angle > 4, `${low} px too low it turned ${ball().angle - angle}`);
    assert.ok(under > 1.5 * S, `${low} px too low it is ${under} px above the floor`);
    desk.mouse.up();
    assert.equal(ball()?.state, 'rolling', `${low} px too low`);
  }
  // A new one, pushed a short way.
  for (const low of [0, 24]) {
    await inHand(500, 300, null, { from: 1500 });
    await desk.mouse.moves([{ x: 500, y: FLOOR - R(), ms: 200 }]); await desk.play(300);
    await desk.mouse.moves([{ x: 560, y: desk.mouse.at.y + low, ms: 100 }]);
    desk.mouse.up();
    assert.equal(ball()?.state, 'rolling', `a small one ${low} px too low`);
  }
});

test('rolled along the floor past a window in front of it, it goes down and up gently, wherever the mouse is', async () => {
  for (const low of [0, 10, 40]) {
    await inHand(300, 300, 20, { from: 1500, windows: [[200, 1400, 200, 420], [500, 760, 640, 900]] });
    await desk.world.play(5 * 60 * SECOND, 200);
    await desk.mouse.moves([{ x: 320, y: FLOOR - R() + low, ms: 400 }]); await desk.play(500);
    let most = 0, last = ball().y;
    for (let x = 320; x <= 960; x += 4) { await desk.mouse.moves([{ x, y: FLOOR - R() + low, ms: 16 }]); most = Math.max(most, Math.abs(ball().y - last)); last = ball().y; }
    assert.ok(most <= 2 * S, `${low} px too low: ${most} px in one frame`);
  }
});

test('nothing of it is drawn above the top of the screen, and no glint of it either', async () => {
  desk = await snowballDesk(['bit'], {});
  const look = createBallLook(SNOW_WEATHER), { ctx } = env, squares = [];
  let clip = null;
  env.ctx = new Proxy({}, { get: (_, key) => (key === 'rect' ? (x, y, w, h) => { clip = { t: y, b: y + h }; } : key === 'fillRect' ? (x, y) => squares.push(y) : () => {}), set: () => true });
  try {
    for (const y of [-20, 0, 25, 200]) for (let now = 0; now < 200 * SNOW_WEATHER.glints.every; now += SNOW_WEATHER.glints.every / 3) {
      clip = null;
      look(12, now, { x: 300, y, angle: 0, sky: 0, twinkles: true });
      if (y < 12 * S) assert.ok(clip?.t >= 0, `with its middle at ${y}`);
    }
  } finally { env.ctx = ctx; }
  assert.ok(squares.length > 20 && squares.every(y => y >= 0), `${squares.length}, the highest at ${Math.min(...squares)}`);
});

test('one that was rolled up on the floor stays as large on a window, and takes nothing there', async () => {
  await inHand(500, 300, 18);
  await desk.world.play(5 * 60 * SECOND, 200);
  const before = snow();
  await desk.mouse.moves([{ x: 500, y: TOP - R(), ms: 200 }, { x: 1300, y: TOP - R(), ms: 1500 }]);
  assert.equal(ball().r, 18);
  assert.ok(Math.abs(snow() - before) < 1);
});

test('on a small page it gets no larger than a fifth of its smaller side', async () => {
  await inHand(100, 100, 8, { width: 700, height: 240, windows: [[20, 680, 160, 210]], at: 'w0:top', from: 640 });
  await desk.world.play(4 * 60 * SECOND, 200);
  for (const x of [600, 60, 600, 60]) await desk.mouse.moves([{ x, y: 150, ms: 900 }]);
  assert.equal(+R().toFixed(6), 48);
});

test('it is on the screen in every frame, wholly between the sides and above the floor, at a small page and a large size, however it is dragged, and however it grows and slips off an edge', async () => {
  const about = (x, lo, hi) => x >= lo - 1e-6 && x <= hi + 1e-6;
  for (const [W, H, size, windows] of [[700, 420, 4, [[0, 700, 200, 390]]], [1600, 900, 8, [[0, 1600, 520]]]]) {
    await inHand(W / 2, 120, null, { width: W, height: H, options: { size }, size, windows, who: ['bit'], from: W / 2 });
    const y = windows[0][2], look = () => { const r = ball().r * size; assert.ok(about(ball().x, r, W - r) && about(ball().y, 0, H - 20 - r), `${ball().x}, ${ball().y} of ${r}`); };
    for (const [x, to, ms] of [[0, y - 20, 200], [W, y - 20, 300], [0, y - 10, 900], [0, y + 80, 100], [W, H, 400], [0, H, 900], [W, H, 100], [W / 2, 0, 60], [W, y, 200], [0, y, 16]]) {
      const { x: x0, y: y0 } = desk.mouse.at, n = Math.ceil(ms / 16);
      for (let k = 1; k <= n; k++) { await desk.mouse.moves([{ x: x0 + (x - x0) * k / n, y: y0 + (to - y0) * k / n, ms: 16 }]); look(); }
    }
    assert.ok(ball().r > 7, `${ball().r}`);
  }
});

test('on a window close under the top of the screen it stays on the edge as it grows, so large that about half of it is seen, and can be let go, pressed and lifted there', async () => {
  for (const top of [45, 60, 80, 110, 130]) {
    await inHand(300, top - 20, 7, { windows: [[60, 1540, top]], at: 'w0:top', from: 1500 });
    await desk.world.play(5 * 60 * SECOND, 200);
    const most = Math.min(16, top / S), there = () => assert.ok(ball().y + R() <= top + 0.01 && ball().y >= -4 * S, `under ${top}: from ${ball().y - R()} to ${ball().y + R()}, ${ball().r} units`);
    const { y } = desk.mouse.at;
    for (const x of [1400, 100, 1400, 100, 800]) for (const from = desk.mouse.at.x, n = 60, k = { i: 1 }; k.i <= n; k.i++) { await desk.mouse.moves([{ x: from + (x - from) * k.i / n, y, ms: 16 }]); there(); }
    assert.equal(+ball().r.toFixed(6), +most.toFixed(6), `under ${top}`);
    await desk.play(400);
    desk.mouse.up();
    await desk.until(() => !ball() || ball().state === 'lying'); await desk.play(400);
    there();
    desk.mouse.to({ x: 5, y: 700 }); await desk.play(200);
    assert.ok(desk.boxes().every(b => b.y >= 0), 'nothing above the screen takes a click');
    // Pressed and let go without a move; and lifted and put back.
    for (const up of [0, 30]) {
      desk.mouse.press({ x: ball().x, y: Math.max(1, ball().y) });
      if (up) await desk.mouse.moves([{ x: ball().x, y: Math.max(0, desk.mouse.at.y - up), ms: 200 }, { x: ball().x, y: Math.max(1, desk.mouse.at.y), ms: 200 }]);
      await desk.play(300);
      desk.mouse.up();
      await desk.until(() => !ball() || ball().state === 'lying'); await desk.play(400);
      assert.ok(ball(), `under ${top} it is gone`);
      there();
    }
  }
});

test('one that is much too large for a window close under the top of the screen lies there, takes clicks only on the screen and stays when it is pressed', async () => {
  await inHand(700, 100, 16, { windows: [[60, 1540, 180]], at: 'w0:top', from: 1500 });
  desk.mouse.up();
  await desk.until(() => ball()?.state === 'lying');
  // The window goes up with it.
  for (let top = 180; top >= 45; top -= 5) { desk.let([[60, 1540, top]]); await desk.play(50); }
  desk.mouse.to({ x: 5, y: 700 });
  await desk.play(2 * SECOND);
  assert.ok(ball().y < 0 && desk.boxes().length && desk.boxes().every(b => b.y >= 0 && b.height > 0), JSON.stringify(desk.boxes()));
  assert.deepEqual(desk.mouse.press({ x: ball().x, y: 10 }), { thing: 'snowman-1' });
  await desk.play(300);
  desk.mouse.up();
  await desk.until(() => !ball() || ball().state === 'lying'); await desk.play(200);
  assert.ok(ball() && ball().y + R() <= 45.01);
});

test('dragged fast across a wide screen it takes what lies under all of its way', async () => {
  await inHand(300, TOP - 18, 4, { lies: 2 });               // (it has room for all of that)
  const before = snow(340, 1260);
  await desk.mouse.moves([{ x: 1300, y: TOP - 18, ms: 16 }]);
  await desk.play(16);
  assert.ok(snow(340, 1260) < 0.35 * before, `${snow(340, 1260)} of ${before}`);
});

test('the snow under its middle half carries it, whatever gap there is right under its middle; and it lies on a window narrower than itself', async () => {
  await inHand(800, 400, 14);
  await desk.world.play(5 * 60 * SECOND, 200);
  for (const x of [794, 798, 802, 806]) desk.take(x, 99);
  desk.mouse.up();
  await desk.until(() => ball()?.state === 'lying'); await desk.play(100);
  const under = Array.from({ length: 15 }, (_, i) => desk.depth(ball().x + (i - 7) * S)), lies = under.reduce((sum, h) => sum + h, 0) / 15 - own.sits;
  assert.ok(lies > 0.5 && under[7] === 0, `${under}`);
  assert.ok(Math.abs((TOP - ball().y - R()) / S - lies) < 0.3, `it lies ${(TOP - ball().y - R()) / S} up, and that is ${lies}`);
  // (Rubbed together on the wide one below, where there is room for that.)
  await inHand(800, 400, 14, { windows: [[770, 830, TOP], [1000, 1560, TOP + 200]], at: 'floor' });
  desk.mouse.up();
  await desk.until(() => ball()?.state === 'lying'); await desk.play(200);
  assert.ok(ball().state === 'lying' && ball().y < TOP - R() + 1 && ball().y > TOP - R() - 8 * S, `${ball().y}`);
});

test('it bursts into 80 pieces at most, and its snow comes down over as many columns as it is wide', async () => {
  for (const r of [16, 20]) {
    await inHand(800, TOP - R(r) - own.breaks * S - 60, r);
    await desk.world.play(5 * 60 * SECOND, 200);
    for (let x = 402; x < 1200; x += S) desk.take(x, 3);
    const before = Array.from({ length: 200 }, (_, i) => desk.depth(402 + i * S));
    particles.clear();
    desk.mouse.up();
    await desk.until(() => !ball());
    const n = particles.count();
    assert.ok(n > 40 && n <= 80, `${n} pieces of one of ${r}`);
    const more = before.filter((h, i) => desk.depth(402 + i * S) > h + 0.2).length;
    assert.ok(more > 1.4 * r && more <= 2 * r + 2, `on ${more} columns`);
  }
});

// ---------- whom it hits ----------
const { hits, riding } = SNOW_WEATHER;
// (There is little snow on its way: it stays about as large as that.)
// Rolls it at somebody who is on the window (or wherever `gets` puts them), so fast (units a second), from so far beside them (pixels). Then it has been let go.
async function rolls(who, r, { speed = 260, from = 300, at = 800, apart = 60, every = 16, gets = () => {}, windows = [[200, 1400, TOP]], lies = 2.5, ...more } = {}) {
  await inHand(at - from - speed * own.throws.over / SECOND * S, TOP - R(r) - 2, null, { who: [].concat(who), at: 'w0:top', from: at, windows, lies, ...more });
  [].concat(who).forEach((id, i) => desk.world.place(id, 'w0:top', at + apart * i));
  ball().r = r;
  await gets();
  desk.every = every;
  await fling(speed, 0);
}
// Another one like it on the same desk, from as far beside it.
async function again(r, { speed = 340, from = 300, at = 800 } = {}) {
  await desk.another();
  const x = at - from - speed * own.throws.over / SECOND * S, y = TOP - R(r) - 2;
  await desk.mouse.moves([{ x: desk.mouse.at.x, y: 200, ms: 160 }, { x, y: 200, ms: 400 }, { x, y, ms: 240 }]);
  await desk.play(160);
  ball().r = r;
  await fling(speed, 0);
}
async function fling(vx, vy) {
  const { x, y } = desk.mouse.at, part = own.throws.over / SECOND * S;
  await desk.mouse.moves([{ x: x + vx * part, y: y + vy * part + (vy ? 0 : 6), ms: own.throws.over }]);
  desk.mouse.up();
}
// Until somebody is in it (true), or it has met everybody there is and hasn't got anybody a moment later.
const inside = () => !!ball()?.riders?.some(one => one.since !== null);
// Since when somebody has been in it.
const since = () => Math.min(...ball().riders.filter(one => one.since !== null).map(one => one.since));
async function takes(met = 1, most = 3 * SECOND) {
  for (const end = desk.world.now + most; ball() && !inside() && desk.world.now < end; await desk.play(1)) if (ball().met?.size >= met) { await desk.play(3 * desk.every); break; }
  return inside();
}
// Each frame until then, and how fast the ball was in each.
async function frames(ms, look = () => {}) { for (const end = desk.world.now + ms; desk.world.now < end;) { await desk.play(1); look(); } }
// How much of its speed it lost when it met somebody, beyond what it loses anyway (a share), and whether it was still there after that.
async function meets(id, most = 3 * SECOND) {
  const me = desk.me(id);
  let was = null, now = null;
  for (const end = desk.world.now + most; ball() && !ball().met.has(me) && desk.world.now < end;) { was = ball().vx; await desk.play(1); }
  now = ball()?.vx ?? null;
  return { lost: now === null ? null : 1 - now / (was - Math.sign(was) * own.slows * S * desk.every / SECOND), there: !!ball() };
}
// Whether it lies or stands on its head within the next moments.
async function tips(id, ms = 700) { const me = desk.me(id); let most = 0; await frames(ms, () => { most = Math.max(most, Math.abs(me.rot)); }); return most; }
const wellAgain = async (id, most = 30 * SECOND) => { const me = desk.me(id); await desk.until(() => me.idle && !leftOn(me).length, most).catch(() => {}); assert.deepEqual(leftOn(me), [], id); };

const bare = () => { for (let x = 202; x < 1400; x += S) desk.take(x, 9); };      // (so that it stays as large as it is)
// How somebody can be there, on something.
const THERE = {
  stands: () => {},
  sits: id => { const me = desk.me(id); arrive(me, { ...me.anchor, rest: 'sit' }); },
  sleeps: id => { const me = desk.me(id); desk.runtime.commands.run(me, async g => { me.sleeping = true; me.pose.eyes = 'sleep'; for (;;) await wait(1000, g); }); },
  walks: id => { const me = desk.me(id), { ledge } = me.anchor; desk.runtime.commands.run(me, g => travelTo({ ledge, dx: 900, rest: 'stand' }, g, 'walk')); },
};
test('a large one takes along whoever stands, sits, walks or sleeps there, and rolls on with them, a share slower', async () => {
  for (const [how, gets] of Object.entries(THERE)) {
    await rolls('bit', 12, { gets: async () => { gets('bit'); await desk.play(100); } });
    const { lost } = await meets('bit');
    assert.ok(Math.abs(lost - hits.costs) < 0.02, `${how}: it lost ${lost}`);
    assert.ok(await takes(), how);
    const me = desk.me('bit'), x = ball().x;
    assert.equal(me.sleeping, false);
    await desk.play(300);
    assert.ok(ball().x > x + 100 && Math.abs(me.x - ball().x) < R() + 1 && Math.abs(me.y - ball().y) < 2 * R(), `${how}: it is at ${me.x}, ${me.y}, the ball at ${ball().x}, ${ball().y}`);
    await desk.until(() => !ball());
    await wellAgain('bit');
  }
});

test('one that was rolled up as large as that takes somebody along, without a word from the test about its size', async () => {
  await inHand(210, 300, null, { windows: [[100, 1560, TOP]], at: 'w0:top', from: 1400 });
  await desk.world.play(5 * 60 * SECOND, 200);
  for (const x of [1000, 210, 1000]) await desk.mouse.moves([{ x, y: TOP - R() + 6, ms: 1200 }]);
  assert.ok(ball().r > hits.large, `${ball().r}`);
  await desk.play(200);
  await fling(260, 0);
  assert.ok(await takes());
});

// (One under 11 of its pixels: weather-caught.test.mjs.)
test('one that is only dropped bowls over and bursts there', async () => {
  await inHand(804, 260, 14, { at: 'w0:top', from: 800 });
  desk.mouse.up();
  const me = desk.me('bit');
  await desk.until(() => !me.idle);
  assert.equal(ball(), null);
  assert.ok(await tips('bit') > 1.4);
});

test('what counts is how large it is beside them: a small ball takes a tiny one along each time, one of 13 units a huge one only every second time', async () => {
  for (const [size, r, along] of [[-2, 7, true], [2, 13, false]]) {
    const gets = async () => { bare(); desk.runtime.setCompanion('bit', { size }); await desk.play(50); };
    await rolls('bit', r, { speed: 340, gets });
    assert.ok(await takes(), `size ${size}, the first time`);
    await desk.until(() => !ball()); await wellAgain('bit', 60 * SECOND);
    desk.world.place('bit', 'w0:top', 800);
    await again(r);
    assert.equal(await takes(), along, `size ${size}, the second time`);
    if (!along) assert.ok(!ball() && await tips('bit') > 1.2);
  }
});

// Everybody it can't take along: how they get there, and what comes of it: whether it costs the ball some speed, whether they fall over and whether the ball goes on.
const nowhere = (id, kind, rest = 'stand') => { const me = desk.me(id), ledge = { id: 'made-up', ownerId: null, kind, geom: () => ({ x1: 700, x2: 900, y: me.y, room: 500 }) }; return { ledge, dx: 100, rest }; };
const goesOn = (id, fn) => { const me = desk.me(id); desk.runtime.commands.run(me, async g => { fn(me); for (;;) await wait(1000, g); }); };
const LINES = {
  'one that can\'t be hit': { host: { hittable: () => 'no' }, costs: false, falls: false },
  'one that is busy with others': { host: { hittable: () => 'busy' }, costs: false, falls: false, specks: true },
  'one that hangs': { gets: id => goesOn(id, me => { const spot = nowhere(id, 'edge', 'hang'); me.y -= 90; me.rot = Math.PI; me.anchor = spot; }), costs: true },
  'one high up in a jump': { gets: id => goesOn(id, me => { me.jump = 40; }), costs: true, falls: true },
  'one on somebody\'s head': { gets: id => goesOn(id, me => { me.anchor = nowhere(id, 'top'); }), costs: true, falls: true },
  'one that hovers': { id: 'ghost', gets: id => goesOn(id, me => { me.anchor = nowhere(id, 'air'); }), costs: true, falls: true },
  'one at Still': { gets: id => desk.runtime.setCompanion(id, { activity: 'still' }), costs: false, falls: false, specks: true },
  'one that sleeps at Still': { gets: id => { desk.runtime.setCompanion(id, { activity: 'still' }); THERE.sleeps(id); }, costs: true, falls: true },
  // (Nobody there is today has so large a face.)
  'one whose face is too large for it': { id: block('broad', 44, 10, { eyes: [2, 40] }), costs: true, falls: true },
};
for (const [who, { id = 'bit', gets = () => {}, host = {}, costs, falls, specks = costs }] of Object.entries(LINES)) {
  test(`${who} isn't taken along: the ball goes on${costs ? ', a share slower' : ''}`, async () => {
    await rolls(id, 13, { host, gets: async () => { gets(id); await desk.play(50); } });
    const me = desk.me(id), { gen } = me, { lost, there } = await meets(id);
    assert.ok(there, 'it goes on');
    assert.deepEqual(ball().riders, [], 'its seat is still free');
    assert.ok(Math.abs(lost - (costs ? hits.costs : 0)) < 0.02, `it lost ${lost}`);
    assert.equal([...props].some(o => o.kind === 'specks'), specks, 'snow sticks to it');
    if (host.hittable) assert.equal(me.gen, gen, 'it goes on with what it does');
    const x = ball().x, tilt = await tips(id, 500);
    assert.ok(!ball() || (!inside() && ball().x > x), 'nobody is in it');
    if (falls !== undefined) assert.ok(falls ? tilt > 1.2 : tilt < 0.6, `turned by ${tilt}`);
  });
}

test('of two of whom one is on the other one\'s head the lower one goes along, also when the ball comes to the upper one first', async () => {
  await rolls(['bit', 'terminal'], 13, { every: 48, gets: async () => {
    desk.world.place('terminal', 'w0:top', 800);
    goesOn('bit', me => { me.anchor = nowhere('bit', 'top'); }); await desk.play(48);
  } });
  await desk.until(() => ball().met.size === 2);
  assert.equal(ball().met.values().next().value, desk.me('bit'));
  assert.ok(await takes(2));
  await desk.play(150);
  assert.ok(Math.abs(desk.me('terminal').x - ball().x) < R() + 1 && desk.me('terminal').y < TOP - S);
  assert.ok(await tips('bit') > 1.2);
});

test('where the host holds everybody still it bursts on whom it hits', async () => {
  await rolls('bit', 13, { gets: () => holdIdle(true) });
  const me = desk.me('bit'), { there } = await meets('bit');
  assert.equal(there, false);
  assert.ok(!me.idle);
});

test('five in a row: the first is taken along, and whoever else there is room for, three in all at most; the others are bowled over, and each costs it its share', async () => {
  const five = ['bit', 'fox', 'tux', 'clawd', 'snail'], went = new Set(), tilt = Object.fromEntries(five.map(id => [id, 0])), lost = [];
  await rolls(five, 14, { speed: 440, at: 600, apart: 120 });
  for (let was = ball(), { vx } = was, met = 0; ball(); vx = ball()?.vx, met = ball()?.met.size) {
    await desk.play(1);
    if (ball()?.met.size > met) lost.push(1 - ball().vx / (vx - (met ? riding : own).slows * S * desk.every / SECOND));
    if (ball()?.met.size) assert.equal(ball().met.values().next().value, desk.me('bit'));
    if (inside() && desk.world.now > since() + 2 * riding.draws) assert.ok(Math.abs(desk.me('bit').x - ball().x) < R() + 1, 'the first is in it');
    for (const { rider } of ball()?.riders ?? []) went.add(rider.me.design.id);
    assert.ok(!ball() || ball().riders.length <= riding.most);
    for (const id of five) tilt[id] = Math.max(tilt[id], Math.abs(desk.me(id).rot));
  }
  assert.ok(went.has('bit') && went.size > 1 && went.size < 5, `in it were ${[...went]}`);
  assert.equal(lost.length, 5);
  for (const share of lost) assert.ok(Math.abs(share - hits.costs) < 0.02, `${lost}`);
  await frames(500, () => { for (const id of five) tilt[id] = Math.max(tilt[id], Math.abs(desk.me(id).rot)); });
  for (const id of five) assert.ok(tilt[id] > 1.2, `${id}: turned by ${tilt[id]}`);
  for (const id of five) await wellAgain(id, 60 * SECOND);
});

test('two that it touches at once: the nearer one gets in first, and both are in it', async () => {
  // How far one that stands upright is from the ball, or from such a point, by the parts that take clicks; and where that is as it comes from the left and touches them.
  const far = ({ hit: { x, y, s, parts } }, at = ball()) => Math.min(...parts.map(([l, t, r, b]) => Math.hypot(Math.max(x + l * s - at.x, 0, at.x - x - r * s), Math.max(y + t * s - at.y, 0, at.y - y - b * s))));
  const touches = me => { const at = { x: me.x - 300, y: TOP - R() }; while (far(me, at) > R()) at.x += 0.25; return at.x; };
  const nearer = new Set();
  // (Both at once, but for a few pixels: which of them is the nearer one goes by that. Their arms move while they stand there, so where the
  // ball touches them can be a square further off by the time it comes, and it goes several pixels a frame: so they stand in a few places,
  // each some pixels further on, until each of them was the nearer one.)
  const places = [3, 1, 5].flatMap(on => [0, -1, 1, -2, 2, -3, 3, -4, 4, -5, 5, -6, 6].map(shift => ({ on, shift })));
  for (const { on, shift } of places) {
    if (nearer.size === 2) break;
    const asked = [];
    await rolls(['bit', 'terminal'], 13, { speed: 440, host: { hittable: me => { asked.push({ id: me.design.id, x: ball().x, far: far(me) }); return 'yes'; } },
      gets: async () => { const [bit, terminal] = ['bit', 'terminal'].map(desk.me); desk.world.place('bit', 'w0:top', 800 + on); desk.world.place('terminal', 'w0:top', 800 + on); await desk.play(50); desk.world.place('terminal', 'w0:top', 800 + on + touches(bit) - touches(terminal) + shift); await desk.play(50); } });
    await desk.until(() => asked.length === 2);
    const [first, second] = asked;
    await desk.play(400);
    assert.deepEqual(ball().riders.map(({ rider, since: at }) => [rider.me.design.id, at !== null]), [[first.id, true], [second.id, true]]);
    for (const { id } of asked) assert.ok(Math.abs(desk.me(id).x - ball().x) < R(), `${id} is in it`);
    if (first.x !== second.x) continue;
    assert.ok(first.far <= second.far, `${first.id} at ${first.far}, ${second.id} at ${second.far}`);
    nearer.add(first.id);
  }
  assert.equal(nearer.size, 2, 'each of them was the nearer one once, at the same place of the ball');
});

// ---------- in the ball ----------
// Looks at every frame of a ride, from when it's in the ball on: what is wrong with it, and how it went.
function ridesWell(me, edge = TOP) {
  const wrong = new Set(), got = { frames: 0, turns: 0, lifted: 0, wrong, off: null, first: null };
  got.look = drawing => {
    const b = ball(), deep = lowestOf(me) - edge;
    if (!inside()) return;
    if (deep > 1.1 && b.y < edge) wrong.add(`${deep.toFixed(1)} px of it are under the edge`);
    if (got.first === null) { got.first = spin(me.rot); if (Math.abs(got.first) > 0.3) wrong.add(`it gets in turned by ${got.first}`); }
    if (desk.world.now <= since() + riding.draws + desk.every) return;           // (it is on its way in)
    if (b.lift && b.lift === b.needed && deep < -2.1) wrong.add(`it is lifted ${-deep.toFixed(1)} px too high`);
    const shown = drawing.nearest(b.x + b.vx * b.rest / SECOND, b.y + b.vy * b.rest / SECOND - b.lift), mine = drawing.all.find(d => d !== shown && Math.abs(d.x - Math.round(me.x)) < 0.01 && Math.abs(d.y - Math.round(me.y)) < 0.01) ?? { x: Math.round(me.x), y: Math.round(me.y), rot: 0 };
    // (The middle of its body, or what else of it is to be in the middle of one of that size.)
    const { x, y } = middleOf(insideOf(me, SNOW_WEATHER), Math.round(2 * b.r) * S / 2 / me.s, 0), cos = Math.cos(mine.rot), sin = Math.sin(mine.rot), far = Math.hypot(mine.x + (x * cos - y * sin) * me.s - shown.x, mine.y + (x * sin + y * cos) * me.s - shown.y);
    got.frames++;
    if (far > 1.6) wrong.add(`its middle is ${far.toFixed(1)} px off that of the ball`);
    got.off ??= spin(mine.rot - shown.rot);
    if (Math.abs(spin(mine.rot - shown.rot - got.off)) > 0.002) wrong.add(`turned by ${mine.rot}, the ball by ${shown.rot}`);
    const beside = Math.abs(shown.x - b.x - b.vx * b.rest / SECOND);            // (where it would be by now, with what is left of the time)
    if (Math.abs(beside - (b.trembles ? riding.shakes * S : 0)) > 0.6) wrong.add(`the ball is drawn ${beside} px beside its place`);
    got.lifted = Math.max(got.lifted, b.y - shown.y); got.turns = Math.max(got.turns, (mine.rot - got.off) / (2 * Math.PI), Math.abs(b.angle) / (2 * Math.PI));
  };
  return got;
}
test('in every frame it is where the ball is shown and turned as that is, its middle in the middle of it, and nothing of it is under the edge', async () => {
  for (const every of [16, 100, 37]) for (const id of ['bit', 'ghost', 'goldfish', 'docker', 'zeus', 'camelia']) {
    await rolls(id, 13, { every });                        // (it gets larger on its way: only somebody's hands and feet stick out of it then)
    assert.ok(await takes(), id);
    const drawing = watchDrawing(), got = ridesWell(desk.me(id));
    try { while (ball()) { drawing.clear(); await desk.play(1); if (ball()) got.look(drawing); } } finally { drawing.stop(); }
    assert.deepEqual([...got.wrong], [], `${id}, a frame every ${every} ms`);
    assert.ok(got.frames > 400 / every && got.lifted > (['ghost', 'zeus'].includes(id) ? S : -1), `${id}: ${got.frames} frames, lifted by ${got.lifted}`);
    await desk.play(500);
  }
});

test('its eyes are shut as the snow closes, then wide, then they go round, also head down', async () => {
  await rolls('bit', 13);
  assert.ok(await takes());
  const me = desk.me('bit'), eyes = [];
  while (ball()) { if (inside() && me.pose.eyes !== eyes.at(-1)?.eyes) eyes.push({ eyes: me.pose.eyes, cos: Math.cos(me.rot), at: desk.world.now - since() }); await desk.play(1); }
  assert.deepEqual(eyes.slice(0, 2).map(one => one.eyes), ['closed', 'wide']);
  assert.ok(eyes[1].at < 200 && eyes[2].at > riding.wide - 20, 'a blink, then wide for a moment');
  assert.ok(['left', 'up', 'right', 'down'].every(way => eyes.some(one => one.eyes === way)), eyes.map(one => one.eyes).join());
  assert.ok(eyes.slice(1).every(one => one.eyes !== 'closed') && eyes.some(one => one.cos < -0.8), 'also upside down');
});

test('at every turn it thumps along over what sticks out of it: a few specks each time, once, and none where that is less than a unit', async () => {
  // (Something thin on top of it comes out of one of 14 units: by several units, or by less than one.)
  for (const [chimney, sticks] of [[12, true], [9, false]]) {
    await rolls(block(`tall-${chimney}`, 15, 13, { legs: 0, arms: false, chimney }), 14, { gets: bare, speed: 440, at: 600 });
    assert.ok(await takes());
    let over = 0, less = 0, bumps = 0, high = 0;
    while (inside()) {
      particles.clear();
      await desk.play(1);
      if (!ball()) break;
      const { needed } = ball();
      if (needed >= S && high < S) over++;
      if (!needed && high && high < S) less++;
      high = needed && Math.max(high, needed);
      if (particles.count() >= riding.specks) { bumps++; assert.ok(high >= S && needed < high, `at ${needed} of ${high}`); }
    }
    if (sticks) assert.ok(over > 1 && bumps === over, `${over} times over it, ${bumps} bumps`); else assert.ok(less > 1 && !over && !bumps, `${less} times over it, ${over} of them by a unit, ${bumps} bumps`);
  }
});

test('one that is on somebody\'s back or in the air by what the runtime saw at the touch is bowled over', async () => {
  await rolls('bit', 13, { host: { wraps: ({ strike }) => ({ strike: (me, it) => strike(me, { ...it, start: (g, contact) => it.start(g, { ...contact, inAir: true }) }) }) } });
  await meets('bit'); await desk.play(50);
  assert.deepEqual([ball().riders.length, inside()], [0, false]);
  assert.ok(await tips('bit') > 1.2);
  await wellAgain('bit');
});

test('one that only just fits doesn\'t dip into the ground either while it gets in, however wide it stands', async () => {
  const was = hits.large, WIDE = block('wide', 18, 9);
  hits.large = 5;
  try {
    for (const id of [WIDE, 'cow', 'docker', 'snail', 'hamster', 'capybara', 'clawd']) {
      let needs = 0;
      await rolls(id, 13, { speed: 300, gets: () => { bare(); const me = desk.me(id), { r, size } = insideOf(me, SNOW_WEATHER); needs = Math.max(r, size + 0.45, hits.middle) * me.s / S; ball().r = needs; } });
      const me = desk.me(id), deep = [];
      await desk.until(() => ball().riders.length);
      while (ball() && !(inside() && desk.world.now > since() + 2 * riding.draws)) { await desk.play(1); deep.push(lowestOf(me) - TOP); }
      assert.ok(inside() && Math.max(...deep) < 1.1, `${id} in one of ${needs}: ${deep}`);
    }
  } finally { hits.large = was; }
});

test('at a very slow start of its reaction it gets in where the ball is by then, or is bowled over when that is gone', async () => {
  for (const [late, there, gone = () => {}] of [[150, true], [2500, false], [150, false, () => desk.choose({ balls: false })]]) {
    let start = null;
    await rolls('bit', 13, { host: { wraps: ({ strike }) => ({ strike: (me, it) => strike(me, { ...it, async start(g, contact) { for (const until = desk.world.now + late; desk.world.now < until;) await tick(g); start = desk.world.now; await it.start(g, contact); } }) }) } });
    await desk.until(() => ball().riders.length);
    const me = desk.me('bit'), from = { x: me.x, y: me.y };
    gone();
    while (start === null) { await desk.play(1); assert.ok(start !== null || (me.x === from.x && me.y === from.y && me.rot === 0), 'until then it stands there'); }
    assert.equal(inside(), there);
    if (there) { await desk.play(150); assert.ok(Math.abs(me.x - ball().x) < R() + 1); } else assert.ok(await tips('bit') > 1.2);
    await wellAgain('bit');
  }
});

// ---------- how it ends ----------
// Kept as fast as that from the first frame of the ride on.
const keeps = speed => () => { if (inside()) ball().vx = speed * S; };
// Plays on until nobody is in it any more. What the ball was like at the end, and how long that took.
async function rideOut(each = () => {}) {
  const from = since();
  let last = null;
  for (let k = 0; inside(); k++) { if (k > 3000) throw new Error('It never ends'); last = { ...ball(), at: desk.world.now }; each(); await desk.play(1); }
  return { ...last, took: desk.world.now - from };
}
const ENDS = {
  'when it gets slow, after it trembled for a moment': { speed: 200, async check(end) { assert.ok(end.trembles > 200 && end.trembles < riding.trembles + 20 && end.vx === 0 && end.state === 'rolling', `${end.trembles}`); } },
  'after six seconds, however fast it is': { keeps: 45, from: 100, at: 350, speed: 120, async check(end) { assert.ok(Math.abs(end.took - riding.lasts) < 50 && end.trembles === 0, `after ${end.took}`); } },
  'at the side of a window, however slow': { keeps: 25, windows: [[200, 1400, TOP], [960, 1300, 300]], async check(end) { assert.ok(end.x > 860 && end.x <= 960 - end.r * S + 1 && !end.trembles, `at ${end.x}`); } },
  'at the side of the screen, however slow': { keeps: 25, at: 1400, windows: [[200, 1600, TOP]], async check(end) { assert.ok(end.x > 1480 && end.x <= 1600 - end.r * S + 1 && !end.trembles, `at ${end.x}`); } },
  'where it comes down after a long fall': { keeps: 120, at: 600, windows: [[200, 800, TOP]], async check(end) { assert.ok(end.state === 'flying' && end.y > FLOOR - end.r * S - 40, `at ${end.y}`); } },
  'with the weather': { after: 400, ends: () => desk.choose({ kind: 'off' }) },
  'when balls are switched off': { after: 400, ends: () => desk.choose({ balls: false }) },
  'with the weather, while all of it stands still': { after: 400, paused: true, ends: () => desk.choose({ kind: 'off' }) },
  'when balls are switched off, while all of it stands still': { after: 400, paused: true, ends: () => desk.choose({ balls: false }) },
  'with a new size of the page': { after: 400, ends: () => { desk.screen.width = 1200; desk.let([[200, 1000, TOP]]); } },
  'when the weather fails': { after: 400, fails: true, ends: () => { ball().vx = 0; Object.defineProperty(ball(), 'angle', { enumerable: false, get() { throw new Error('made up'); } }); } },
};
for (const [size, name] of [[13, 'the ride'], [8, 'the ride in a middle one']]) for (const [how, { keeps: speed = null, check = () => {}, after = null, ends = () => {}, paused = false, fails = false, ...more }] of Object.entries(ENDS)) {
  test(`${name} ends ${how}: then it stands upright on something, dizzy, and is itself again`, async () => {
    await rolls('bit', size, { lies: size < hits.large ? 1.4 : 2.5, ...more });
    assert.ok(await takes()); assert.equal(!!ball().shell, size < hits.large, 'it has grown for that');
    const me = desk.me('bit'), each = speed ? keeps(speed) : () => {};
    if (after) {
      await desk.play(after);
      assert.ok(inside());
      if (paused) { desk.runtime.pause(); const { x, y, rot } = me; ends(); await desk.play(500); assert.deepEqual([me.x, me.y, me.rot], [x, y, rot], 'nothing moves'); desk.runtime.resume(); } else ends();
    }
    const end = await rideOut(each);
    await check(end);
    if (!after || how.includes('balls')) assert.equal(ball(), null);
    const { x } = me, dizzy = () => [...props].some(o => o.kind === 'dizzy' && o.owner === me) || ['left', 'up', 'right', 'down'].includes(me.pose.eyes);
    assert.ok(Math.abs(x - end.x) < end.r * S + 20, `it comes out at ${x}, the ball was at ${end.x}`);
    // It turns upright without a jerk, and never into the ground.
    let turns = 0, deep = -Infinity;
    for (let { rot } = me, k = 0; !(me.anchor && dizzy()); k++) {
      assert.ok(k < 400, 'dizzy');
      await desk.play(1);
      turns = Math.max(turns, Math.abs(spin(me.rot - rot))); ({ rot } = me);
      if (me.moving && !me.anchor) deep = Math.max(deep, lowestOf(me) - FLOOR);
    }
    assert.ok(turns < 0.8, `turned by ${turns} in a frame`); assert.ok(deep < 2, `${deep} px under the floor`);
    assert.ok(Math.abs(me.rot) < 0.3 && me.y <= FLOOR + 1);
    await wellAgain('bit', 60 * SECOND);
    if (fails) { assert.ok(desk.errors.some(e => /made up/.test(e))); desk.errors.length = 0; }
    let ran = false;
    desk.runtime.commands.run(me, async () => { ran = true; });
    await desk.until(() => ran, SECOND);
  });
}

test('the weather fails in the middle of a ride, and can\'t even clear up: after six and a half seconds it is out all the same', async () => {
  for (const size of [13, 8]) {
    await rolls('bit', size, { lies: size < hits.large ? 1.4 : 2.5 });
    assert.ok(await takes());
    const me = desk.me('bit'), from = desk.world.now;
    await desk.play(400);
    desk.weather.destroy = () => { throw new Error('made up, too'); };
    Object.defineProperty(ball(), 'angle', { enumerable: false, get() { throw new Error('made up'); } });
    await desk.play(100);
    assert.ok(desk.errors.length && !me.anchor); desk.errors.length = 0;
    await desk.until(() => me.anchor, 10 * SECOND);
    assert.ok(desk.world.now - from < SNOW_WEATHER.caught.lasts.rolling + 2 * SECOND, `after ${desk.world.now - from}`);
    await wellAgain('bit', 60 * SECOND);
    assert.equal(me.rot, 0);
  }
});

test('wherever its head is when the ball is gone, it comes out upright on the edge it rolled along, and all of it stays above that and on the screen', async () => {
  for (const id of ['bit', 'docker', 'dino']) for (let part = 0; part < 8; part++) {
    await rolls(id, 13, { at: 1200 - 24 * part, speed: 340, windows: [[200, 1596, TOP]] });
    assert.ok(await takes());
    const me = desk.me(id);
    await desk.until(() => !inside() || spin(me.rot - part * Math.PI / 4) > 0 && spin(me.rot - part * Math.PI / 4) < 0.5);
    if (part % 2) desk.choose({ balls: false }); else await desk.until(() => !ball());
    let deep = -Infinity, jumps = 0;
    for (let k = 0, x = null; !me.anchor; k++) {
      assert.ok(k < 200, `${id}: it stands on something`);
      await desk.play(1);
      if (me.rotAround === 'center' || x !== null) { jumps = Math.max(jumps, Math.abs(me.x - (x ?? me.x))); ({ x } = me); }
      deep = Math.max(deep, lowestOf(me) - TOP);
    }
    assert.ok(deep < 1.5 && me.y === TOP, `${id}, ${part}: ${deep} px under the edge, and it stands at ${me.y}`);
    assert.ok(me.bbox.r <= 1602 && jumps < 3 * S, `${id}, ${part}: as far as ${me.bbox.r}, ${jumps} px in a frame`);
  }
});

test('over the end of a window it falls on with whoever is in it, and rolls on below', async () => {
  await rolls('bit', 13, { windows: [[200, 1000, TOP], [900, 1590, TOP + 80]], speed: 300 });
  assert.ok(await takes());
  const states = [], me = desk.me('bit');
  await rideOut(() => { if (states.at(-1) !== ball().state) states.push(ball().state); assert.ok(Math.abs(me.x - ball().x) < R() + 1 || desk.world.now < since() + 2 * riding.draws); });
  assert.deepEqual(states.slice(0, 3), ['rolling', 'flying', 'rolling']);
});

test('all of it stands still while the page is paused, and goes on after that', async () => {
  await rolls('bit', 13);
  assert.ok(await takes());
  await desk.play(300);
  const me = desk.me('bit'), { x, y, rot } = me, at = ball().x;
  desk.runtime.pause();
  await desk.play(20 * SECOND);
  assert.deepEqual([me.x, me.y, me.rot, ball().x], [x, y, rot, at]);
  desk.runtime.resume();
  await desk.play(100);
  assert.ok(inside() && ball().x > at && ball().x < at + 80, `from ${at} to ${ball().x}`);
});

test('when the window it rolls on moves or closes, it goes on as a ball does', async () => {
  for (const windows of [[[200, 1400, TOP + 40]], [[]]]) {
    await rolls('bit', 13);
    assert.ok(await takes());
    await desk.play(200);
    desk.let(windows);
    await desk.play(100);
    assert.ok(inside() && ball().state === 'flying', ball()?.state);
    await rideOut();
    await wellAgain('bit', 60 * SECOND);
  }
});

// ---------- cut short ----------
const middle = () => { const { l, r, t, b } = desk.me('bit').bbox; return { x: (l + r) / 2, y: (t + b) / 2, pointerId: 1 }; };
const CUTS = {
  'picked up': { now() { const at = middle(); desk.runtime.commands.hold('bit', at); return async () => { for (let i = 1; i < 6; i++) { desk.hears({ type: 'move', ...at, x: at.x - 6 * i, y: at.y - 20 * i, pressed: true }); await desk.play(16); } assert.ok(desk.me('bit').held); desk.hears({ type: 'up', ...at, x: at.x - 36, y: at.y - 100 }); }; } },
  'clicked': { now() { const at = middle(); desk.runtime.commands.hold('bit', at); return async () => { desk.hears({ type: 'up', ...at }); await desk.play(16); }; } },
  'given something else to do': { now() {
    // (It begins right there where it was shown last, upright with its middle where that was.)
    const me = desk.me('bit'), { rig: { top, bottom }, s, rot } = me, x = me.x - (top + bottom + 1) / 2 * s * Math.sin(rot);
    desk.runtime.commands.run(me, async g => { assert.ok(Math.abs(me.x - x) < 1 && me.rot === 0, `it begins at ${me.x}, and it was at ${x}`); await wait(300, g); });
  } },
  'sent off': { who: ['bit', 'fox'], now() { desk.runtime.setOnScreen('bit', false); return async () => { await desk.play(400); desk.runtime.setOnScreen('bit', true); }; } },
  'asked for in a duel': { who: ['bit', 'fox'], now() { desk.shown = false; desk.runtime.showMe.play('bit', 'fight.duel', { with: 'fox' }).then(() => { desk.shown = true; }); return () => desk.until(() => desk.shown, 120 * SECOND); } },
  'put at Still': { now() { desk.runtime.setCompanion('bit', { activity: 'still' }); } },
  'given another design': { now() { const done = desk.runtime.replaceDesign('bit', { ...designs.bit, name: 'Bit 2' }); return () => done; } },
};
// (A middle one that caught it has grown for that: nobody gets that ball, it bursts.)
for (const [size, goes] of [[13, 'rolls on alone'], [8, 'bursts, a middle one']]) for (const [how, { who = ['bit'], now }] of Object.entries(CUTS)) for (const when of ['before it is in', 'in the first frame', 'in the middle of a ride']) {
  test(`${how} ${when}: the ball never moves it again and ${goes}, and nothing of it is left`, async () => {
    let after = null, gen = null;
    const cut = () => { ({ gen } = desk.me('bit')); after = now() ?? (() => {}); };
    const sudden = { wraps: ({ strike }) => ({ strike(me, it) { const did = strike(me, it); if (did && !after) Promise.resolve().then(cut); return did; } }) };
    await rolls(who, size, { lies: size < hits.large ? 1.4 : 2.5, host: when === 'before it is in' ? sudden : {}, gets: () => { if (who[1]) desk.world.place(who[1], 'floor', 1300); } });
    if (when === 'before it is in') await desk.until(() => after); else { assert.ok(await takes()); if (when !== 'in the first frame') await desk.play(450); cut(); }
    const me = desk.me('bit');
    if (how === 'asked for in a duel') await desk.until(() => me.gen !== gen, SECOND);      // (that takes a moment to load)
    const { x, vx } = ball(), at = me.x;
    await desk.play(1);
    if (size === 13) {
      assert.deepEqual([ball().riders.length, ball().lift < 60], [0, true], 'its seat is empty');
      assert.ok(ball().x > x && ball().vx > 0.8 * vx, 'it rolls on');
    } else { if (how === 'given another design') await desk.play(48); assert.ok(!ball()); }
    const does = after();
    await desk.play(32);
    assert.ok(!desk.me('bit').hit || Math.abs(desk.me('bit').x - at) < 160, 'it begins where it was');
    await does;
    await desk.until(() => !ball() || !['flying', 'rolling'].includes(ball().state));
    await wellAgain('bit', 120 * SECOND);
    assert.ok(![...props].some(o => ['dizzy', 'snowball'].includes(o.kind)));
  });
}

test('another skin or outfit in the middle of a ride ends nothing', async () => {
  await rolls('bit', 13);
  assert.ok(await takes());
  await desk.play(200);
  desk.runtime.setCompanion('bit', { skin: 'gold', outfit: { head: 'crown' } });
  await desk.play(200);
  assert.ok(inside());
});

test('a press on its face in the ball or on the snow over its body takes the companion, one on the ball beside it goes to nobody', async () => {
  for (const where of ['face', 'body', 'ball']) {
    await rolls('bit', 14);
    assert.ok(await takes());
    const me = desk.me('bit');
    await desk.until(() => Math.cos(me.rot) > 0.9 && desk.world.now > since() + 300);
    const { face } = insideOf(me, SNOW_WEATHER), up = where === 'face' ? -face.y : 1.5, at = { x: me.x + up * me.s * Math.sin(me.rot), y: me.y - up * me.s * Math.cos(me.rot) };
    if (where === 'ball') Object.assign(at, { x: ball().x, y: ball().y + 0.75 * R() });
    assert.ok(Math.hypot(at.x - ball().x, at.y - ball().y) < R(), 'on the ball');
    desk.mouse.to(at);
    const got = desk.mouse.down();
    if (where === 'ball') { assert.ok(!got); assert.ok(inside()); continue; }
    assert.ok(got, where);
    await desk.mouse.moves([{ x: at.x, y: at.y - 80, ms: 160 }]);
    assert.ok(me.held && !inside() && ball(), `${where}: it's in the hand`);
    desk.mouse.up();
    await wellAgain('bit');
  }
});

// ---------- everybody ----------
// (In three parts, so that none of them takes long.)
for (const part of [0, 1, 2]) test(`each of them fits into one that is just large enough to take somebody along, and into larger ones; a whole ride for each (${part + 1} of 3)`, async () => {
  const wrong = [];
  for (const id of ids.filter((_, i) => i % 3 === part)) {
    await rolls(id, 11.2, { gets: bare, speed: 340, every: 33 });
    const me = desk.me(id);
    if (!await takes()) { wrong.push(`${id} isn't taken along`); continue; }
    const drawing = watchDrawing(), got = ridesWell(me);
    try { while (inside()) { drawing.clear(); await desk.play(1); if (inside()) got.look(drawing); } } finally { drawing.stop(); }
    if (got.wrong.size) wrong.push(`${id}: ${[...got.wrong].slice(0, 3)}`);
    if (got.frames < 15) wrong.push(`${id}: only ${got.frames} frames`);
    await desk.until(() => me.idle && !leftOn(me).length, 60 * SECOND).catch(() => {});
    if (leftOn(me).length) wrong.push(`${id} after it: ${leftOn(me)}`);
    if (desk.errors.length) wrong.push(`${id}: ${desk.errors.splice(0).map(String)}`);
  }
  assert.deepEqual(wrong, []);
});
