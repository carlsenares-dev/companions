// A middle snowball of the person's that catches whom it hits (engine/weather/hits.js, ball.js, stuck.js): when it does, how large it gets and of whose snow, that it rolls along with them or that they are stuck in it, and how they
// get out again, whatever happens meanwhile. In the real runtime with the real snow and a mouse that takes the ball and throws or drops it. (The ride itself, and how it ends: weather-big.test.mjs.)
//   node --test tools/weather-caught.test.mjs
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { block } from './lib/plain-blocks.mjs';
import { snowballDesk } from './lib/snowball-desk.mjs';
import { leftOn } from './lib/left-on.mjs';
import { lowestOf } from './lib/in-the-ball.mjs';
import { designs, ids } from './lib/live.mjs';
import { env, wait } from '../engine/core.js';
import { holdIdle } from '../engine/companion.js';
import { hooks } from '../engine/hooks.js';
import { props } from '../engine/stage.js';
import { createHits } from '../engine/weather/hits.js';
import { insideOf } from '../engine/weather/inside.js';
import { movesOf } from '../engine/weather/stuck.js';
import { SNOW_WEATHER } from '../engine/weather/snow.js';

const { ball: own, hits, caught } = SNOW_WEATHER, S = 4, TOP = 520, FLOOR = 880, SECOND = 1000;
// (A middle ball of 6.2 units has to grow to more than 8.5 round this one, whatever size any of ours has.)
const WIDE = block('wide', 16, 9);
let desk = null;
const closes = async () => { holdIdle(false); const wrong = desk?.errors ?? []; await desk?.close(); desk = null; assert.deepEqual(wrong.map(String), []); };
afterEach(closes);
const ball = () => desk.ball(), R = (r = ball().r) => r * S;
const all = () => { let sum = 0; for (let x = 202; x < 1400; x += S) sum += desk.depth(x); return sum; };

// Some on a window, and a ball in the hand, high above them.
// (made: nobody holds one out to the person, they press it out of a hill themselves.)
async function page(who = 'bit', { at = 800, apart = 200, size = 0, lies = 2.5, windows = [[200, 1400, TOP]], dry = false, made = false, ...more } = {}) {
  await closes();
  const all = [].concat(who);
  desk = await snowballDesk(all, { every: 50, lies: made ? 6 : lies, windows, options: { activity: 'background', gatherings: 'never' }, ...made && { host: { idle: () => Infinity } }, ...more });
  all.forEach((id, i) => { if (size) desk.runtime.setCompanion(id, { size }); desk.world.place(id, 'floor', 60 + 90 * i); });
  if (made) { desk.mouse.to({ x: 400, y: 300 }); await desk.until(() => hillAt(400), 5 * SECOND); await desk.play(300); desk.every = 16; await pressed(400); }
  else { await desk.aBall(); desk.every = 16; await desk.grab(); }
  await desk.mouse.moves([{ x: desk.mouse.at.x, y: 180, ms: 160 }]);
  if (dry) await desk.world.play(5 * 60 * SECOND, 200);                      // (it doesn't snow any more)
  await desk.play(200);
  all.forEach((id, i) => desk.world.place(id, 'w0:top', at + apart * i));
  await desk.play(50);
}
const hillAt = (x, y = TOP - 14) => desk.hills().some(({ parts }) => parts.some(b => x >= b.x && x <= b.x + b.width && y >= b.y && y <= b.y + b.height));
async function pressed(x, y = TOP - 14) { const took = desk.mouse.press({ x, y }); await desk.mouse.moves([{ x: x + 12, y, ms: 48 }]); return took; }
// Lets it go right over somebody, so large, so far beside their middle.
async function drops(id, r = 7, beside = 0) {
  const { x, bbox } = desk.me(id);
  await desk.mouse.moves([{ x: x + beside, y: Math.max(20, Math.min(180, bbox.t - 120)), ms: 300 }, { x: x + beside, y: Math.max(20, bbox.t - R(r) - 40), ms: 200 }]);
  await desk.play(160);
  ball().r = r;
  desk.mouse.up();
}
// Throws it at somebody from beside them (from: pixels, below 0 from their left), so fast (units a second), in the air, as high as their middle (or so far `over` the edge).
async function throws(id, speed, { r = 7, from = -160, over = 40 } = {}) {
  const { x, bbox } = desk.me(id), y = Math.min((bbox.t + bbox.b) / 2, TOP - R(r) - over), x0 = x + from, went = speed * own.throws.over / SECOND * S * -Math.sign(from);
  await desk.mouse.moves([{ x: x0, y: 180, ms: 300 }, { x: x0, y, ms: 200 }]);
  await desk.play(160);
  ball().r = r;
  await desk.mouse.moves([{ x: x0 + went, y, ms: own.throws.over }]);
  desk.mouse.up();
}
// Until it has touched somebody: what became of it then, 'stuck', 'rolls' or null (it burst).
async function touches(most = 3 * SECOND) {
  for (const end = desk.world.now + most; ball() && !ball().shell; await desk.play(1)) if (desk.world.now > end) throw new Error(`It touches nobody: ${ball().state}`);
  return ball() ? (ball().state === 'stuck' ? 'stuck' : 'rolls') : null;
}
const isIn = () => !!ball()?.riders.some(one => one.since !== null);
async function stuck(who, r, more) { await page(who, more); await drops([].concat(who)[0], r); assert.equal(await touches(), 'stuck'); await desk.until(isIn, SECOND); return desk.me([].concat(who)[0]); }
const what = () => ball()?.stuck?.how?.what ?? null;
async function wellAgain(id, most = 30 * SECOND) { const me = desk.me(id); await desk.until(() => me.idle && !leftOn(me).length, most).catch(() => {}); assert.deepEqual(leftOn(me), [], id); }
async function tips(id, ms = 700) { const me = desk.me(id); let most = 0; for (const end = desk.world.now + ms; desk.world.now < end;) { await desk.play(1); most = Math.max(most, Math.abs(me.rot)); } return most; }
// Another one for the hand: one that came back, or a new one.
async function another() { await desk.until(() => !ball() || (ball().state === 'lying' && desk.boxes())); await (ball() ? desk.grab() : desk.another()); await desk.mouse.moves([{ x: desk.mouse.at.x, y: 180, ms: 160 }]); }

// ---------- when it catches somebody ----------
test('a middle one catches a companion the first time, the next one bowls it over, and so on, for each of them by itself', async () => {
  await page(['bit', 'fox']);
  const got = { bit: [], fox: [] };
  for (const id of ['bit', 'bit', 'fox', 'bit', 'fox', 'bit']) {
    await drops(id);
    got[id].push(await touches());
    if (!got[id].at(-1)) assert.ok(await tips(id) > 1.2, `${id} is bowled over`);
    await wellAgain(id);
    if (got.bit.length + got.fox.length < 6) await another();
    desk.world.place('bit', 'w0:top', 800); desk.world.place('fox', 'w0:top', 1000); await desk.play(50);
  }
  assert.deepEqual(got, { bit: ['stuck', null, 'stuck', null], fox: ['stuck', null] });
});

test('one that comes down beside them and only brushes them with its edge closes round nobody, whatever its size; the next one that comes down on them does', async () => {
  await page('bit');
  const me = desk.me('bit'), half = me.shapes.normal.bw * me.s / 2;
  for (const side of [1, -1]) {
    const x = me.x;
    await drops('bit', 7, side * (half + R(7) * 0.6));
    for (const end = desk.world.now + 1.2 * SECOND; desk.world.now < end && ball(); await desk.play(1)) assert.ok(!ball().shell && !ball().riders.length, 'it closes round nobody');
    assert.ok(Math.abs(me.x - x) < 12 * S, `from ${x} to ${me.x}`);
    await wellAgain('bit');
    await another();
  }
  await drops('bit', 7, half * 0.8);
  assert.equal(await touches(), 'stuck', 'on its shoulder');
});

test('a hand that is past somebody before it lets go has hit them all the same, with one of any size, and from wherever it holds it', async () => {
  for (const [r, speed] of [[4, 900], [7, 900], [15, 900], [15, 1500]]) {
    await page('bit');
    const me = desk.me('bit'), { gen } = me;
    await throws('bit', speed, { r, from: -200 });
    assert.ok(desk.mouse.at.x > me.bbox.r, `${speed}: let go at ${desk.mouse.at.x}, behind ${me.bbox.r}`);
    await desk.play(200);
    assert.notEqual(me.gen, gen, `a ball of ${r} units, ${speed} units a second`);
  }
  // Away from somebody it hits nobody.
  await page('bit');
  const me = desk.me('bit'), { gen } = me;
  await throws('bit', -900, { r: 7, from: -70 });
  await desk.play(300);
  assert.equal(me.gen, gen);
});

test('thrown straight down through somebody and the edge they stand on, it stays up there with them', async () => {
  for (const r of [7, 15]) {
    await page('bit');
    const me = desk.me('bit'), { x, bbox, gen } = me;
    await desk.mouse.moves([{ x, y: 180, ms: 300 }, { x, y: bbox.t - R(r) - 20, ms: 200 }]); await desk.play(160);
    ball().r = r;
    await desk.mouse.moves([{ x, y: TOP + 85, ms: own.throws.over }]); desk.mouse.up();
    for (const end = desk.world.now + 2 * SECOND; desk.world.now < end; await desk.play(1)) assert.ok(me.y <= TOP + 1, `a ball of ${r} units: it is at ${me.y}`);
    assert.notEqual(me.gen, gen, 'it was hit');
    await wellAgain('bit', 60 * SECOND);
  }
});

test('also when the ball has only just been picked up', async () => {
  await closes();
  desk = await snowballDesk(['bit'], { every: 50, lies: 2.5, windows: [[200, 1400, TOP]], options: { activity: 'background', gatherings: 'never' } });
  desk.world.place('bit', 'floor', 60); await desk.aBall(); desk.every = 16; await desk.until(() => desk.boxes());
  const { x, y } = ball(), me = desk.me('bit');
  desk.world.place('bit', 'w0:top', x + 110); await desk.play(50);
  const { gen } = me; ball().r = 7;
  desk.mouse.press({ x, y });
  desk.mouse.to({ x: x + 260, y: y - 10 }); await desk.play(50); desk.mouse.up();
  await desk.play(200);
  assert.notEqual(me.gen, gen);
});

test('a hand that stood still far back, or passed them longer ago than a moment, has hit nobody there', async () => {
  await page('bit');
  const me = desk.me('bit'), { gen, x, bbox } = me, y = (bbox.t + bbox.b) / 2;
  await desk.mouse.moves([{ x: x - 200, y: 180, ms: 300 }, { x: x - 200, y, ms: 200 }]); await desk.play(160);
  ball().r = 7;
  await desk.mouse.moves([{ x: x + 160, y, ms: 60 }, { x: x + 170, y, ms: 200 }, { x: x + 290, y, ms: own.throws.over }]); desk.mouse.up();
  await desk.play(300);
  assert.equal(me.gen, gen);
});

test('one that comes down beside somebody who stands sideways goes by how wide they are then', async () => {
  await page('bit');
  const me = desk.me('bit'), half = me.shapes.side.bw * me.s / 2;
  assert.ok(me.shapes.side.bw < me.shapes.normal.bw);
  desk.runtime.commands.run(me, async g => { me.view = 'side'; Object.assign(me.shape, { bw: me.shapes.side.bw }); Object.assign(me.target, { bw: me.shapes.side.bw }); await wait(5000, g); });
  await desk.play(200);
  await drops('bit', 7, half + 3);
  for (const end = desk.world.now + 1.2 * SECOND; desk.world.now < end && ball(); await desk.play(1)) assert.ok(!ball().shell && !ball().riders.length, 'it closes round nobody');
});

test('a large one that touches somebody takes them along, though they duck or the last one has just hit them (one that flies high enough goes over whoever ducks)', async () => {
  await page('bit');
  for (let k = 0; k < 6; k++) {
    desk.world.place('bit', 'w0:top', 800); await desk.play(50);
    await throws('bit', 450, { r: 15, over: 4 });
    let taken = false;
    for (const end = desk.world.now + 1.5 * SECOND; desk.world.now < end && !taken; await desk.play(1)) taken = !!ball()?.riders.length;
    assert.ok(taken, `the ${k + 1}th`);
    await another();
  }
});

test('a small one doesn\'t catch anybody, and a large one is as it was', async () => {
  for (const r of [own.size, hits.middle - 0.2, hits.large + 0.2]) {
    await page();
    await drops('bit', r);
    assert.equal(await touches(), null, `${r} units`);
    await wellAgain('bit');
  }
  await page('bit', { size: 2 });
  await drops('bit', 7);
  assert.equal(await touches(), null, '7 units are a small one for a huge Bit');
});

test('one that a companion threw catches nobody', async () => {
  for (const [from, asks] of [[undefined, 1], [{}, 0]]) {
    await page();
    let asked = 0;
    const seat = { free: () => true, wayFor() { asked++; return null; } }, it = createHits({ kind: SNOW_WEATHER, host: { cast: () => [], hittable: () => 'yes', strike: () => true } });
    assert.equal(it.hit(desk.me('bit'), { x: 760, y: TOP - 20, r: 7, vx: 400, vy: 0, thrown: true, from, seat }), 'stop');
    assert.equal(asked, asks);
  }
});

const NOT = {
  'that keeps still': { gets: me => desk.runtime.setCompanion(me.design.id, { activity: 'still' }) },
  'asleep': { gets: me => desk.runtime.commands.run(me, async g => { me.sleeping = true; me.pose.eyes = 'sleep'; for (;;) await wait(1000, g); }) },
  'while everybody is held still': { gets: () => holdIdle(true), next: true },
  'on a page with less motion': { calm: true },
  'busy with somebody else': { host: { wraps: () => ({ hittable: () => 'busy' }) } },
};
for (const [how, { gets = () => {}, calm = false, next = false, ...more }] of Object.entries(NOT)) test(`somebody ${how} isn't caught: a middle one bursts there, as before`, async () => {
  const { matchMedia } = globalThis;
  if (calm) globalThis.matchMedia = query => ({ matches: query.includes('reduced-motion'), addEventListener() {}, removeEventListener() {} });
  try {
    await page('bit', more);
    gets(desk.me('bit')); await desk.play(100);
    await drops('bit');
    assert.equal(await touches(), null);
    await desk.play(300);
    assert.equal(desk.me('bit').held, false);
    if (!next) return;
    // (That one didn't count: the next one catches it.)
    holdIdle(false); await wellAgain('bit', 60 * SECOND); await another();
    desk.world.place('bit', 'w0:top', 800); await desk.play(50); await drops('bit');
    assert.equal(await touches(), 'stuck');
  } finally { if (calm) globalThis.matchMedia = matchMedia; }
});

test('it closes round them within 160 ms, as large as they need: no smaller than it was, with all the thick of their body in it, and never over 13 of their pixels', async () => {
  for (const [id, size, r] of [['clawd', 0, 7], ['docker', 0, 6.2], ['dino', 0, 6.2], ['anansi', 0, 6.2], ['zeus', 2, 11.5], ['tux', -2, 4]]) {
    await page(id, { size });
    const me = desk.me(id), its = me.s / S, to = Math.max(r, insideOf(me, SNOW_WEATHER).r * its);
    await drops(id, r);
    assert.equal(await touches(), 'stuck', id);
    const from = desk.world.now, sizes = [ball().r];
    while (ball().r < to - 1e-6) { await desk.play(1); sizes.push(ball().r); assert.ok(sizes.length < 14, `${id}: ${sizes}`); }
    assert.ok(desk.world.now - from <= caught.grows + 16, `${id}: within ${desk.world.now - from} ms`);
    assert.ok(sizes.every((one, i) => !i || (one >= sizes[i - 1] && one - sizes[i - 1] < 0.16 * (to - r) + 0.01)), `${id}: bit by bit, ${sizes}`);
    await desk.play(200);
    assert.ok(Math.abs(ball().r - to) < 1e-6 && ball().r <= SNOW_WEATHER.inside.most * its + 1e-6, `${id}: ${ball().r}, not ${to}`);
  }
});

const TIGHT = {
  // The companion fits the eight-unit visibility check, the ball extends past the screen.
  'at the side of the screen': { at: 9 * S, r: 10, windows: [[0, 1400, TOP]] },
  'between two windows': { who: WIDE, r: 6.2, windows: [[200, 1400, TOP], [600, 766, 300], [834, 1000, 300]] },
  'close under the top of the screen': { who: WIDE, r: 6.2, windows: [[200, 1400, 66]], under: true },
};
for (const [how, { who = 'bit', r = 7, under = false, ...more }] of Object.entries(TIGHT)) test(`${how} there is no room for that: it's bowled over, and the next one with room catches it`, async () => {
  await page(who, more);
  const me = desk.me(who);
  if (more.at) {
    assert.equal(me.x, more.at);
    assert.ok(me.x + insideOf(me, SNOW_WEATHER).x * me.s < R(r));
  }
  if (under) {                                             // (it can't be dropped from above there: it comes from the side)
    await desk.mouse.moves([{ x: me.x - 300, y: 28, ms: 300 }]); await desk.play(160);
    ball().r = r;
    await desk.mouse.moves([{ x: me.x - 236, y: 28, ms: own.throws.over }]); desk.mouse.up();
  } else await drops(who, r);
  assert.equal(await touches(), null);
  assert.ok(await tips(who) > 1.2);
  await wellAgain(who, 60 * SECOND);
  if (under) return;
  desk.let([[200, 1400, TOP]]); await desk.play(200);
  await another();
  desk.world.place(who, 'w0:top', 800); await desk.play(50);
  await drops(who, r);
  assert.equal(await touches(), 'stuck');
});

// ---------- the way it goes on ----------
test('from 60 units a second sideways and with 20 free units before it, it rolls on with them; slower, or with something in the way, they are stuck there', async () => {
  const wall = x => ({ windows: [[200, 1400, TOP], [x, x + 200, 300]] });
  for (const [speed, more, way, says] of [[caught.rolls + 8, {}, 'rolls', 'fast enough'], [caught.rolls - 6, {}, 'stuck', 'too slow'], [200, {}, 'rolls', 'fast'],
    [200, wall(800 + (caught.ahead + 7 + 14) * S), 'rolls', 'a window far enough away'], [200, wall(840), 'stuck', 'a window close by']]) {
    await page('bit', more);
    await throws('bit', speed, { from: speed > 100 ? -300 : speed < caught.rolls ? -100 : -130 });
    assert.equal(await touches(), way, `${says}, at ${speed}`);
    await desk.until(isIn, SECOND);
    const { x } = ball();
    await desk.play(300);
    if (way === 'rolls') assert.ok(ball().x > x + 0.1 * speed * S && Math.abs(desk.me('bit').x - ball().x) < R() + 1, `${says}: it takes them along`);
    else assert.ok(ball().state === 'stuck' && Math.abs(ball().x - 800) < 2 * S, `${says}: at ${ball().x}`);
    await desk.until(() => !ball()); await wellAgain('bit', 60 * SECOND);
  }
});

test('over the end of a window it falls on with whoever it caught, and lets them out dizzy', async () => {
  await page('bit', { at: 900, windows: [[200, 1000, TOP]] });
  await throws('bit', 200, { from: -300 });
  assert.equal(await touches(), 'rolls');
  const states = new Set(), me = desk.me('bit');
  while (ball()) { states.add(ball().state); await desk.play(1); }
  assert.ok(states.has('flying') && me.y > TOP, [...states].join());
  await desk.until(() => [...props].some(o => o.kind === 'dizzy' && o.owner === me), 20 * SECOND);
  await wellAgain('bit', 60 * SECOND);
});

// ---------- whose snow ----------
test('what it grows by comes from the edge there, one unit a column at most, and all of that is there again afterwards, with the ball\'s own snow and no more', async () => {
  for (const [id, r] of [[WIDE, 6.2], ['anansi', 6.2], ['clawd', 7], ['docker', 6.2]]) {
    // (Snow that could lie higher, so that nothing is lost for want of room.)
    await page(id, { lies: 1.2, dry: true });
    const me = desk.me(id), before = Array.from({ length: 300 }, (_, c) => desk.depth(202 + c * S)), lay = all();
    await drops(id, r);
    assert.equal(await touches(), 'stuck');
    await desk.until(() => ball().shell.part === 1, SECOND);
    const now = before.map((_, c) => desk.depth(202 + c * S)), took = before.map((h, c) => h - now[c]), sum = took.reduce((a, b) => a + b, 0);
    assert.ok(Math.max(...took) <= 1 + 1e-6, `${id}: ${Math.max(...took)} of one column`);
    const wants = (ball().shell.to ** 2 - r * r) / own.gains;
    assert.ok(sum <= wants + 1e-6 && (wants < 1 || sum > 4), `${id}: it took ${sum}, and grew by ${wants}`);
    await desk.until(() => !ball());
    await desk.until(() => me.idle); await desk.play(600);
    const after = all(), most = own.holds * r * r * SNOW_WEATHER.lumps.leaves;
    // (Where it came down with its weight the snow is pressed, which counts as snow that is gone.)
    assert.ok(after <= lay + most + 1e-6, `${id}: ${after}, from ${lay} and ${most} of the ball`);
    assert.ok(after > lay + 0.2 * most, `${id}: only ${after - lay} came back of ${most}`);
  }
});

test('with nothing to take there it grows all the same, and where it bursts nothing is there that wasn\'t', async () => {
  await page(WIDE, { lies: 1.2, dry: true });
  for (let x = 202; x < 1400; x += S) desk.take(x, 9);
  await drops(WIDE, 6.2);
  assert.equal(await touches(), 'stuck');
  await desk.until(() => ball().shell.part === 1, SECOND);
  assert.ok(ball().r > 8.5 && all() < 1e-6, `${ball().r}`);
  await desk.until(() => !ball()); await desk.play(SECOND);
  assert.ok(all() <= own.holds * 6.2 ** 2 * SNOW_WEATHER.lumps.leaves + 1e-6, `${all()}`);
});

test('cut short, or with balls switched off, all it took is where it was', async () => {
  for (const [ends, exact] of [[() => desk.choose({ balls: false }), true], [() => desk.runtime.setOnScreen(WIDE, false), false]]) {
    await page([WIDE, 'bit'], { lies: 1.2, dry: true });
    const lay = all();
    await drops(WIDE, 6.2);
    await touches(); await desk.play(400);
    assert.ok(all() < lay - 4);
    ends(); await desk.play(50);
    assert.ok(!ball());
    if (exact) assert.ok(Math.abs(all() - lay) < 0.5, `${all()}, not ${lay}`); else assert.ok(all() > lay && all() <= lay + own.holds * 6.2 ** 2 * SNOW_WEATHER.lumps.leaves + 1e-6, `${all()}, from ${lay}`);
  }
});

// ---------- stuck in it ----------
test('stuck in it: they look at themselves, rock to and fro, hop and strain, it falls in two, and out they come, all within two and a half seconds', async () => {
  for (const id of ['bit', 'clawd', 'ghost']) {
    const me = await stuck(id, 7), from = desk.world.now, order = [], eyes = {}, tilts = [];
    while (ball()) { const now = what(); if (now && order.at(-1) !== now) order.push(now); if (now) (eyes[now] ??= new Set()).add(me.pose.eyes); if (now === 'rocks') tilts.push(me.rot); await desk.play(1); }
    assert.deepEqual(order, ['hit', 'looks', 'rocks', 'hops', 'strains'], id);
    assert.ok(eyes.hit.has('wide') && eyes.looks.has('down') && eyes.rocks.has('left') && eyes.rocks.has('right') && eyes.strains.has('closed'), JSON.stringify(Object.entries(eyes).map(([k, v]) => [k, ...v])));
    assert.ok(Math.max(...tilts) > 0.15 && Math.min(...tilts) < -0.15, `${id}: to both sides`);
    let up = 0, spreads = false;
    while (!me.idle) { up = Math.max(up, me.jump); spreads ||= me.shape.bh > me.shapes.normal.bh; await desk.play(1); }
    assert.ok(up > 4 * me.s && spreads, `${id}: it leaps out, stretched`);
    assert.ok(desk.world.now - from <= 2.5 * SECOND, `${id}: after ${desk.world.now - from} ms`);
    assert.equal(me.y, TOP);
    await wellAgain(id);
  }
});

test('how it moves in there has no jumps, for either number of hops and either side', () => {
  for (const dir of [-1, 1]) for (const hops of caught.stuck.hops) for (const aside of [-1, 0, 1]) {
    const { at, ends } = movesOf(caught, { dir, hops, aside, step: aside && caught.stuck.far });
    let last = at(0), crumbs = 0;
    const most = { roll: 0.03, along: 0.2, up: 0.3, press: 0.02, lean: 0.03, out: 0.15 };
    for (let ms = 2; ms < ends; ms += 2) {
      const now = at(ms);
      for (const [key, by] of Object.entries(most)) assert.ok(Math.abs(now[key] - last[key]) <= by, `${key} at ${ms}: from ${last[key]} to ${now[key]} (${dir}, ${hops}, ${aside})`);
      assert.ok(now.crumbs >= crumbs && !now.over);
      crumbs = now.crumbs; last = now;
    }
    assert.ok(at(ends).over && crumbs === caught.stuck.rocks + hops, 'a crumb falls at each');
    assert.equal(Math.sign(at(ends).along), aside);
  }
});

test('it hops away from the pointer, and where there is no room for that it hops where it is', async () => {
  for (const [side, more] of [[-1, {}], [1, {}], [1, { windows: [[200, 1400, TOP], [600, 760, 300]] }]]) {
    await stuck('bit', 7, more);
    desk.mouse.to({ x: 800 + side * 120, y: 300 });
    const xs = [], ups = [];
    while (ball()) { xs.push(ball().x); ups.push(ball().lift); await desk.play(1); }
    const went = (xs.at(-1) - xs[0]) / S;
    assert.ok(Math.max(...ups) > 2 * S, 'it hops');
    if (more.windows) assert.ok(went <= 0 && went > -4, `${went}`); else assert.ok(went * side < -2 * (caught.stuck.far - 1), `the pointer on side ${side}, and it went ${went}`);
  }
});

test('while they are in there a press or a click on the snow is nobody\'s, nothing of it takes one, and afterwards no frame is asked for', async () => {
  await stuck('bit', 9);
  const kinds = new Set();
  while (ball()) { assert.equal(desk.boxes(), null); kinds.add(desk.weather.level()); await desk.play(1); }
  assert.ok(!kinds.has('still'));
  await desk.until(() => desk.me('bit').idle); await desk.play(700);
  assert.ok(!ball());
  await wellAgain('bit');
});

// (In three parts, so that none of them takes long.)
for (const part of [0, 1, 2]) test(`each of them, stuck in one, is itself again after two and a half seconds; nothing of it gets under the edge, and it never jumps (${part + 1} of 3)`, async () => {
  const wrong = [];
  for (const id of ids.filter((_, i) => i % 3 === part)) {
    await page(id);
    await drops(id, 7);
    if (await touches() !== 'stuck') { wrong.push(`${id} isn't caught`); continue; }
    const me = desk.me(id), from = desk.world.now;
    await desk.until(isIn, SECOND).catch(() => {});
    let last = null, deep = -Infinity, jumps = 0, turns = 0;
    while (ball()) {
      await desk.play(1);
      const now = { x: me.x, y: me.y - me.jump, rot: me.rot };
      if (last && desk.world.now > from + 120) { jumps = Math.max(jumps, Math.hypot(now.x - last.x, now.y - last.y)); turns = Math.max(turns, Math.abs(now.rot - last.rot)); }
      last = now; if (ball()) deep = Math.max(deep, lowestOf(me) - TOP);
    }
    if (deep > 1.6) wrong.push(`${id}: ${deep.toFixed(1)} px under the edge`);
    if (jumps > 4 * S || turns > 0.25) wrong.push(`${id}: ${jumps.toFixed(1)} px and ${turns.toFixed(2)} in a frame`);
    await desk.until(() => me.idle, 20 * SECOND).catch(() => {});
    if (desk.world.now - from > 2.55 * SECOND) wrong.push(`${id}: only after ${desk.world.now - from} ms`);
    await desk.until(() => !leftOn(me).length, 20 * SECOND).catch(() => {});
    if (leftOn(me).length) wrong.push(`${id} after it: ${leftOn(me)}`);
    if (desk.errors.length) wrong.push(`${id}: ${desk.errors.splice(0).map(String)}`);
  }
  assert.deepEqual(wrong, []);
});

// ---------- how it ends ----------
const ENDS = {
  'with the weather': { ends: () => desk.choose({ kind: 'off' }) },
  'when balls are switched off': { ends: () => desk.choose({ balls: false }) },
  'with the weather, while all of it stands still': { paused: true, ends: () => desk.choose({ kind: 'off' }) },
  'when its window is closed': { floor: true, ends: () => desk.let([[]]) },
  'when its window is minimized, and another one is there': { floor: true, windows: [[200, 1400, TOP], [300, 700, 200, 400]], ends: () => desk.let([[], [300, 700, 200, 400]]) },
  'when its window goes to another screen': { floor: true, ends: () => desk.let([[2200, 3400, TOP]]) },
  'with a new size of the page': { ends: () => { desk.screen.width = 1200; desk.let([[200, 1000, TOP]]); } },
  'when everybody has to hold still': { ends: () => holdIdle(true), after: () => holdIdle(false) },
  'when the weather fails': { fails: true, ends: () => { Object.defineProperty(ball(), 'angle', { enumerable: false, get() { throw new Error('made up'); } }); } },
  'when the weather fails, and can\'t even clear up': { fails: true, late: caught.lasts.stuck, ends: () => { desk.weather.destroy = () => { throw new Error('made up, too'); }; Object.defineProperty(ball(), 'angle', { enumerable: false, get() { throw new Error('made up'); } }); } },
};
for (const [how, { ends, after = () => {}, paused = false, fails = false, floor = false, late = 0, ...more }] of Object.entries(ENDS)) for (const ms of [40, 700, 1300]) {
  test(`stuck in it, ${ms} ms after the touch it ends ${how}: they are out at once, upright and on something`, async () => {
    const me = await stuck('bit', 7, more), since = desk.world.now;
    await desk.play(ms);
    assert.equal(ball().state, 'stuck');
    if (paused) { desk.runtime.pause(); const { x, y, rot } = me; ends(); await desk.play(500); assert.deepEqual([me.x, me.y, me.rot], [x, y, rot], 'nothing moves'); desk.runtime.resume(); } else ends();
    await desk.play(100);
    if (late) { await desk.until(() => me.anchor, 5 * SECOND); assert.ok(desk.world.now - since < late + 1.5 * SECOND, `after ${desk.world.now - since} ms`); } else assert.ok(!ball());
    after();
    await desk.until(() => me.anchor && Math.abs(me.rot) < 0.3, 20 * SECOND);
    assert.equal(me.y > TOP, floor, `it stands at ${me.y}`);
    if (fails) { assert.ok(desk.errors.some(e => /made up/.test(e))); desk.errors.length = 0; }
    await wellAgain('bit', 60 * SECOND);
    let ran = false;
    desk.runtime.commands.run(me, async () => { ran = true; });
    await desk.until(() => ran, SECOND);
  });
}

test('the window it stands on moves: it goes along, or is out of it, and is well again', async () => {
  for (const windows of [[[240, 1440, TOP]], [[200, 1400, TOP + 40]], [[850, 1400, TOP]]]) {
    const me = await stuck('bit', 7);
    await desk.play(300);
    desk.let(windows);
    while (ball()) { await desk.play(1); if (ball()) assert.ok(Math.abs(me.x - ball().x) < 2 * R(), 'they go together'); }
    await wellAgain('bit', 60 * SECOND);
    assert.ok(me.y <= FLOOR);
  }
});

test('while the page is paused they stay in it, however long, and none of their time is over', async () => {
  for (const speed of [0, 200]) {
    if (speed) { await page(); await throws('bit', speed, { from: -300 }); assert.equal(await touches(), 'rolls'); await desk.until(isIn, SECOND); } else await stuck('bit', 7);
    await desk.play(300);
    const me = desk.me('bit'), { x, y, rot } = me, mine = ball();
    desk.runtime.pause();
    await desk.play(20 * SECOND);
    assert.deepEqual([me.x, me.y, me.rot], [x, y, rot]);
    desk.runtime.resume();
    await desk.play(100);
    assert.ok(ball() === mine && isIn(), 'and it goes on');
    await desk.until(() => !ball()); await wellAgain('bit', 60 * SECOND);
  }
});

// ---------- cut short ----------
const middle = () => { const { l, r, t, b } = desk.me('bit').bbox; return { x: (l + r) / 2, y: (t + b) / 2, pointerId: 1 }; };
const CUTS = {
  'picked up': { now() { const at = middle(); desk.runtime.commands.hold('bit', at); return async () => { for (let i = 1; i < 6; i++) { desk.hears({ type: 'move', ...at, x: at.x - 6 * i, y: at.y - 20 * i, pressed: true }); await desk.play(16); } assert.ok(desk.me('bit').held); desk.hears({ type: 'up', ...at, x: at.x - 36, y: at.y - 100 }); }; } },
  'clicked': { now() { const at = middle(); desk.runtime.commands.hold('bit', at); return async () => { desk.hears({ type: 'up', ...at }); await desk.play(16); }; } },
  'given something else to do': { now() { const me = desk.me('bit'); desk.runtime.commands.run(me, async g => { assert.equal(me.rot, 0); await wait(300, g); }); } },
  'sent off': { who: ['bit', 'fox'], now() { desk.runtime.setOnScreen('bit', false); return async () => { await desk.play(400); desk.runtime.setOnScreen('bit', true); }; } },
  'put at Still': { now() { desk.runtime.setCompanion('bit', { activity: 'still' }); } },
  'given another design': { async now() { await desk.runtime.replaceDesign('bit', { ...designs.bit, name: 'Bit 2' }); } },
};
for (const [how, { who = 'bit', now }] of Object.entries(CUTS)) for (const ms of [0, 60, 800, 1400]) {
  test(`stuck in it and ${how} ${ms} ms after the touch: the ball bursts, never moves it again, and nothing of it is left`, async () => {
    await stuck(who, 7, { apart: 400 });
    if (ms) await desk.play(ms);
    const { x } = desk.me('bit'), does = await now() ?? (() => {});
    await desk.play(1);
    assert.ok(!ball());
    const goes = does();
    await desk.play(32);
    assert.ok(!desk.me('bit').hit || Math.abs(desk.me('bit').x - x) < 160, 'it begins where it was');
    await goes;
    await wellAgain('bit', 120 * SECOND);
    assert.ok(![...props].some(o => ['dizzy', 'snowball'].includes(o.kind)));
  });
}

// The same for other kinds of body: tiny, huge, flat, long, wide, without legs, one that floats, one of wire.
const BODIES = [['clawd', 0, 7], ['chrome', 0, 7], ['ghost', 0, 7], ['docker', 0, 6.5], ['zeus', 2, 12], ['tux', -2, 5], ['snail', 0, 7], ['clippy', 0, 6.5], ['anansi', 0, 6.2], ['goldfish', 0, 7]];
const SUDDEN = {
  'picked up': id => { const { l, r, t, b } = desk.me(id).bbox, at = { x: (l + r) / 2, y: (t + b) / 2, pointerId: 1 }; desk.runtime.commands.hold(id, at); desk.hears({ type: 'move', ...at, y: at.y - 60, pressed: true }); return () => desk.hears({ type: 'up', ...at, y: at.y - 60 }); },
  'its window closed': () => desk.let([[]]),
  'its window moved': () => desk.let([[260, 1460, TOP - 40]]),
  'the weather off': () => desk.choose({ kind: 'off' }),
  'balls switched off': () => desk.choose({ balls: false }),
  'another size': id => desk.runtime.setCompanion(id, { size: desk.me(id).design.id === 'zeus' ? 0 : 1 }),
  'the runtime gone': () => desk.runtime.destroy(),
};
for (const [how, ends] of Object.entries(SUDDEN)) test(`${how} while somebody is stuck in it or rolls along, whoever it is and whenever: nothing of it is left`, async () => {
  for (const [i, [id, size, r]] of BODIES.entries()) for (const rolls of [false, true]) {
    await page(id, { size, lies: 1.6 });
    if (rolls) await throws(id, 200, { r, ...size < 0 ? { from: -130, over: 20 } : { from: -300 } }); else await drops(id, r);
    assert.equal(await touches(), rolls ? 'rolls' : 'stuck', `${id}, ${rolls}`);
    await desk.play([0, 100, 350, 600, 900, 1100, 1300, 1500, 1700, 1900][(i + (rolls ? 5 : 0)) % 10]);
    const me = desk.me(id), after = await ends(id);
    if (how === 'the runtime gone') { await desk.world.pass(100); assert.ok(!desk.left().length && !me.hit?.held, id); continue; }
    await desk.play(100); await after?.();
    await desk.until(() => !ball()?.shell && me.idle && me.anchor, 60 * SECOND);
    await wellAgain(id, 120 * SECOND);
    assert.ok(me.y <= FLOOR + 1 && me.x > 0 && me.x < 1600, `${id} at ${me.x}, ${me.y}`);
    assert.deepEqual(desk.errors.map(String), [], id);
  }
});

// ---------- a hand ----------
test('only the primary button picks up a companion by its head or through the snow before its body', async () => {
  for (const ways of ['stuck', 'rolls']) for (const where of ['head', 'body']) {
    if (ways === 'stuck') { await stuck('bit', 7); await desk.play(400); } else { await page(); await throws('bit', 90, { from: -130 }); assert.equal(await touches(), 'rolls'); await desk.until(isIn, SECOND); await desk.play(150); }
    let regions = [];
    desk.runtime.on('hitRegions', list => { regions = list; });
    await desk.play(1);
    const me = desk.me('bit'), up = (where === 'head' ? 11 : 3) * me.s, at = { x: Math.round(me.x + up * Math.sin(me.rot)), y: Math.round(me.y - up * Math.cos(me.rot)) };
    if (where === 'body') assert.ok(Math.hypot(at.x - ball().x, at.y - ball().y) < R() + 1, 'on the ball');
    // (The desktop lets a click through wherever there is no box: it would never get here.)
    const under = regions.filter(({ parts }) => parts.some(b => at.x >= b.x && at.x <= b.x + b.width && at.y >= b.y && at.y <= b.y + b.height)).map(({ id }) => id);
    assert.deepEqual(under, ['bit'], `${ways}, ${where}`);
    desk.mouse.to(at);
    const down = button => desk.hears({ type: 'down', pointerId: 1, button, ...at });
    const mine = ball();
    assert.equal(down(2), false);
    desk.mouse.up();
    assert.ok(!me.held && ball() === mine && isIn());
    assert.equal(down(0), 'bit', `${ways}, ${where}`);
    await desk.mouse.moves([{ x: at.x, y: at.y - 80, ms: 160 }]);
    assert.ok(me.held && !ball(), `${ways}, ${where}: it is in the hand, and the ball is gone`);
    desk.mouse.up();
    await desk.until(() => !ball());
    await wellAgain('bit', 60 * SECOND);
  }
});

test('whoever wants a ball of the snow gets it at once: a press into it, a ball off a snowman or one rubbed together frees whoever is in the other one', async () => {
  // (`large`: also in one that took somebody along as large as that.)
  const ways = { stuck: () => drops('bit', 7), rolls: () => throws('bit', 100, { r: 7, from: -130 }), large: () => throws('bit', 200, { r: 13, from: -300 }) };
  for (const [way, goes] of Object.entries(ways)) {
    await page('bit', { made: true });
    await goes();
    await desk.until(isIn, 3 * SECOND);
    const me = desk.me('bit'), mine = ball();
    assert.ok(hillAt(300), `${way}: a hill to press into`);
    assert.match((await pressed(300))?.thing ?? '', /^snow-/, way);
    assert.ok(ball() !== mine && ball().state === 'inHand' && ball().mine, `${way}: one is in the hand`);
    await desk.play(50);
    desk.mouse.up();
    assert.ok(me.anchor || !isIn());
    await wellAgain('bit', 60 * SECOND);
  }
});

test('it comes down in the middle of a hill: what is left of that beside it can be pressed into at once', async () => {
  await stuck('bit', 7, { lies: 6 });
  assert.ok(hillAt(500) && hillAt(1100), JSON.stringify(desk.hills()));
  assert.ok(!hillAt(ball().x) && !hillAt(ball().x + 60), 'not where it is, and hops about');
});

test('three strokes through the snow beside them roll one together, and they are out', async () => {
  await page('bit', { dry: true });
  await desk.thin();
  await drops('bit'); assert.equal(await touches(), 'stuck'); await desk.until(isIn, SECOND);
  const mine = ball();
  await desk.play(500);                                    // (for a second after a press there is none: rub.js)
  await desk.rubs();
  await desk.play(60);
  assert.ok(ball() && ball() !== mine && !ball().shell, `${ball()?.state}`);
  await wellAgain('bit');
});

test('the uppermost ball of a snowman is lifted off at once, too', async () => {
  await page('bit', { made: true });
  // One of the person's own set down on the snow is a snowman of one ball.
  await desk.mouse.moves([{ x: 400, y: 180, ms: 200 }, { x: 400, y: TOP - 60, ms: 200 }]); await desk.play(200);
  ball().r = 8;
  desk.mouse.up();
  await desk.until(() => hooks.weather.snowmen().men.some(man => man.own), 3 * SECOND);
  await desk.play(SNOW_WEATHER.press.fresh + SECOND);
  const man = hooks.weather.snowmen().men.find(one => one.own);
  await desk.until(() => hillAt(1100), 5 * SECOND); await desk.play(300); await pressed(1100); await desk.mouse.moves([{ x: desk.mouse.at.x, y: 180, ms: 160 }]);
  desk.world.place('bit', 'w0:top', 800);
  await drops('bit', 7);
  assert.equal(await touches(), 'stuck'); await desk.until(isIn, SECOND);
  const mine = ball(), [{ top, tall }] = man.balls, [{ r }] = man.stack, at = { x: man.x, y: man.y + (top + tall / 2) * man.s };
  assert.match(desk.mouse.press(at)?.thing ?? '', /^snowman-/);
  desk.mouse.to({ x: at.x, y: at.y - 14 });
  assert.ok(ball() !== mine && ball()?.state === 'inHand' && ball().r === r);
  desk.mouse.up();
  await wellAgain('bit', 60 * SECOND);
});
