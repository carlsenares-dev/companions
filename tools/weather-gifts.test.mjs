// What becomes of a snowball that somebody held out and nobody took (engine/weather/endings.js, offers.js): thrown at somebody, put into a snowman, thrown up onto its maker's own head, or it crumbles; that it is one ball all the
// way, that a snowball is only made of snow that can be seen, and that nothing is left of any of it, whatever comes in between. In the real runtime with the real snow.   node --test tools/weather-gifts.test.mjs
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { snowballDesk } from './lib/snowball-desk.mjs';
import { leftOn } from './lib/left-on.mjs';
import { only } from './lib/snow-sizes.mjs';
import { isCurrent } from '../engine/core.js';
import { doing as recordOf, during, refusal } from '../engine/records.js';
import { holdIdle } from '../engine/companion.js';
import { fighters } from '../engine/abilities/snowballfight.js';
import { hooks } from '../engine/hooks.js';
import { distanceTo } from '../engine/pointer.js';
import { props } from '../engine/stage.js';
import { fights } from '../engine/weather/moves.js';
import { SNOW_WEATHER } from '../engine/weather/snow.js';

const S = 4, TOP = 520, SECOND = 1000, MINUTE = 60 * SECOND, { offers, snowman, playing, ball: own } = SNOW_WEATHER, HAD = { holds: offers.holds, most: snowman.most };
SNOW_WEATHER.building.late = 0;                            // (each snowfall has a time of its own for it: here they all have the same)
only('small');
let desk = null, doing = new Map();
const closes = async () => { holdIdle(false); const wrong = desk?.errors ?? []; await desk?.close(); desk = null; Object.assign(offers, { holds: HAD.holds }); snowman.most = HAD.most; assert.deepEqual(wrong.map(String), []); };
afterEach(closes);

const WINDOWS = [[200, 1400, TOP]], LEDGE = { id: 'w0:top', ownerId: 'w0', geom: () => desk.world.screen.surfaces[0] };
const people = () => desk.runtime.inspect.cast, gifts = () => hooks.weather?.gifts?.() ?? {}, men = () => hooks.weather?.snowmen().men ?? [];
const gift = () => [...props].find(o => o.gift) ?? null, snowballs = () => [...props].filter(o => o.kind === 'snowball');
// How many balls there are, and the one there is: { x, y }.
const balls = () => snowballs().length + !!desk.ball(), theOne = () => { const { x, y, r } = desk.ball() ?? snowballs()[0]; return { x, y, r }; };
// They stand there, { id: x }, and do nothing by themselves but what they are asked here in every frame, as anybody who rests is, about what the person could be given (`only`: only those). It has stopped snowing, unless `falls`, the snow lies as deep everywhere and there is room
// for more, and the pointer rests beside the first of them.
async function page(who, { falls = false, holds = 400, up = -40, side = 1, sizes = {}, lies = 4, ...more } = {}) {
  await closes();
  offers.holds = holds; doing = new Map();
  desk = await snowballDesk(Object.keys(who), { every: 32, windows: WINDOWS, lies, ...more });
  for (const [id, x] of Object.entries(who)) { if (sizes[id]) desk.runtime.setCompanion(id, { size: sizes[id] }); desk.world.place(id, 'w0:top', x); }
  if (!falls) { while (hooks.weather.snows()) { desk.world.pass(20 * SECOND); await desk.play(100); } await desk.lie(); for (let x = 202; x < 1400; x += S) desk.take(x, 1); }
  await desk.play(1000);
  rests(Object.keys(who)[0], { side, up });
  await desk.play(offers.rests);
}
const rests = (id, { side = 1, up = -40, far = Math.max(40, 15 * desk.me(id).s) } = {}) => { const { l, r, b } = desk.me(id).bbox; desk.mouse.to({ x: side > 0 ? r + far : l - far, y: b + up * desk.me(id).s / S }); };
function asks(only = null) {
  for (const me of people()) {
    const its = doing.get(me);
    if ((only && !only.includes(me.design.id)) || me.moving || !me.anchor || !me.idle || (its && isCurrent(its))) continue;
    const script = hooks.weather?.notice?.(me);
    if (script) desk.runtime.commands.run(me, async g => { doing.set(me, g); try { await script(g); } finally { if (doing.get(me) === g) doing.delete(me); } });
  }
}
// Plays on until that is so, a frame at a time, with those (nobody: []) asked.
async function on(there, { asks: who = [], each = () => {}, most = 60 * SECOND } = {}) {
  for (const end = desk.world.now + most; !there();) { assert.ok(desk.world.now < end, `still waiting after ${most} ms: ${there}`); asks(who); await desk.play(1); each(); }
}
const heldOut = async id => { try { await on(() => desk.ball()?.offer?.ready, { asks: [id], most: 20 * SECOND }); } catch (e) { throw new Error(`${id} holds none out: ${e.message}`); } };
const over = () => on(() => !gift() && !desk.ball() && people().every(me => me.idle), {});
// What came to lie on the window since: it snows no more, and whoever hops there only treads it down.
const watched = () => { const all = () => Array.from({ length: 300 }, (_, k) => desk.depth(202 + S * k)); let last = all(), more = 0; return { look() { const now = all(); now.forEach((deep, k) => { more += Math.max(0, deep - last[k]); }); last = now; return more; } }; };
const same = (units, more, what) => assert.ok(units > 0 && Math.abs(more - units) < 0.001, `${what}: ${more} of the ball's ${units} units are there again`);

// Some of every kind: with arms, with short ones, round, without hands, floating, wide, tall, tiny.
const BODIES = { bit: 0, clawd: 0, chrome: 0, ghost: 0, snail: 0, docker: 0, zeus: 2, tux: -2 };
const WAYS = {
  somebody: { with: { duck: 1050 }, up: 50 },            // (without hands it is kicked to the side of the pointer, and has to have a way past that)
  snowman: {},
  itself: { before: () => { snowman.most = 0; }, up: 50 },
  crumbled: { before: () => { snowman.most = 0; }, low: true, up: -10 },
};
const starts = async (id, how, more = {}) => {
  const { with: others = {}, before = () => {}, low = false, ...rest } = { ...WAYS[how], ...more }, all = { sizes: { [id]: BODIES[id] }, ...rest }, who = { [id]: 700, ...others };
  // (`low`: the window is right under the top of the screen, with room there for it and a ball in its hand.)
  if (low) { await page(who, all); const { t, b } = desk.me(id).bbox; all.windows = [[200, 1400, Math.round((b - t) / S) * S + 40]]; }
  await page(who, all);
  before();
};

// ---------- what becomes of it ----------
test('a snowman made from an offer takes the big turn until the offer ends', async () => {
  await starts('clawd', 'snowman', { options: { mode: 'lively' } });
  const me = desk.me('clawd'), other = { design: me.design };
  const competing = () => refusal(other, { id: 'snowman', turn: true });
  await on(() => desk.ball()?.offer?.ready, { each() {
    if (!me.idle || recordOf(me)) return;
    const play = hooks.weather.notice(me);
    if (play) desk.runtime.commands.run(me, g => during(g, play.decision, play));
  } });
  const offer = recordOf(me);
  assert.deepEqual([offer.id, offer.size, competing()], ['offer', 'medium', null]);
  await on(() => gifts().snowman);
  assert.equal(offer.size, 'big');
  assert.equal(competing(), 'turn');
  await over();
  assert.equal(competing(), null);
});

for (const how of Object.keys(WAYS)) test(`nobody takes it: ${{ somebody: 'it is thrown at somebody', snowman: 'it goes into a snowman', itself: 'it comes down on its maker\'s own head', crumbled: 'where there is no room for anything it crumbles in its hands' }[how]}; one ball in every frame, that never leaps, and nothing left of it`, async () => {
  for (const id of Object.keys(BODIES)) {
    await starts(id, how);
    const me = desk.me(id);
    await heldOut(id);
    const { units } = desk.ball().offer, { r } = desk.ball(), { hits } = hooks.weather.throws(), snow = watched();
    let was = theOne(), leaps = 0, frames = 0;
    // (Until it is no ball any more, one is there and only that; in the frame in which it changes hands, too.)
    await on(() => frames && !balls(), { each: () => {
      snow.look();
      if (!balls()) return;
      assert.equal(balls(), 1, `${id}: ${balls()} balls`);
      const now = theOne(); frames++;
      if (!snowballs().some(o => o.held === null || o.held === false)) leaps = Math.max(leaps, Math.hypot(now.x - was.x, now.y - was.y) / S);
      if (how !== 'crumbled') assert.ok(Math.abs(now.r - r) < 1e-9, `${id}: as large as it was, not ${now.r}`);
      was = now;
    } });
    assert.ok(leaps < 3.5, `${id}: it leaps by ${leaps} units`);
    if (how === 'somebody') { await on(() => hooks.weather.throws().hits > hits, { most: 2 * SECOND }); assert.equal(hooks.weather.throws().throws, 1); }
    if (how === 'snowman') { same(units, snow.look(), id); await on(() => men().length && !men()[0].site, { most: 90 * SECOND }); assert.deepEqual(men()[0].who, [me]); }
    // (Thrown at somebody or up, or into the snow: what it was made of is there again.)
    if (how === 'itself' || how === 'crumbled') same(units, snow.look(), id);
    await over();
    assert.deepEqual(gifts(), { held: 1, somebody: 0, snowman: 0, itself: 0, crumbled: 0, burst: 0, [how]: 1 }, id);
    for (const one of people()) assert.deepEqual(leftOn(one), [], `${id}: ${one.design.id}`);
    assert.equal(desk.ball(), null);
  }
});

test('it looks at the pointer once more, sighs, and has an idea before it does anything', async () => {
  for (const how of ['somebody', 'snowman', 'itself']) {
    await starts('bit', how);
    await heldOut('bit');
    await on(gift);
    const me = desk.me('bit'), eyes = [], from = desk.world.now;
    await on(() => !gift() || gift().held === false || gift().held === null, { each: () => { if (eyes.at(-1) !== me.pose.eyes) eyes.push(me.pose.eyes); } });
    assert.deepEqual(eyes.slice(0, 4), ['right', 'closed', 'down', 'wide'], how);
    assert.ok(desk.world.now - from > 1.5 * SECOND, how);
  }
});

test('beside a pointer that rests there it is thrown at somebody, over its own head if need be, and never comes nearer to the pointer than it was held out', async () => {
  // (Without hands it goes only to the side on which the ball is, and when the pointer is in the way there: then it is something else.)
  for (const [id, other, how] of [['chrome', 1000, 'somebody'], ['chrome', 420, 'somebody'], ['tux', 420, 'somebody'], ['clawd', 1000, 'somebody'], ['bit', 1000, 'somebody'], ['snail', 420, 'snowman']]) {
    await page({ [id]: 700, duck: other }, { up: -10 });
    await heldOut(id);
    const { at } = desk.mouse, { hits } = hooks.weather.throws(), far = Math.hypot(desk.ball().x - at.x, desk.ball().y - at.y);
    let least = Infinity, gone = false;
    await on(() => gone && !snowballs().length, { each: () => { for (const { x, y } of snowballs()) { gone ||= !!gift(); least = Math.min(least, Math.hypot(x - at.x, y - at.y)); } } });
    await on(() => people().every(me => me.idle), { most: 90 * SECOND });
    assert.equal(gifts()[how], 1, `${id} at ${other}: ${JSON.stringify(gifts())}`);
    assert.equal(hooks.weather.throws().hits, hits + (how === 'somebody'), id);
    // (Its maker gets wider by a pixel as it sinks with a sigh, and the hand with the ball goes along with that.)
    assert.ok(least >= far - S, `${id} at ${other}: ${least} px from the pointer, held out ${far} px from it`);
    assert.deepEqual(desk.mouse.at, at);
  }
});

test('whatever somebody does with one counts as the last throw at each other: the next comes after the usual rest', async () => {
  const { throws } = SNOW_WEATHER, had = { ...throws };
  try {
    for (const how of ['somebody', 'itself']) {
      Object.assign(throws, { again: [20 * SECOND, 20 * SECOND], turns: 0, more: [0, 0], back: 0, middle: 0, same: 0 });
      // (So far apart that they wouldn't rather have a fight; and nothing can be thrown at the other one as long as it is at Still.)
      await starts('bit', how, { with: { duck: 1200 }, host: { idle: () => 0 } });
      if (how === 'itself') desk.runtime.setCompanion('duck', { activity: 'still' });
      // (Long ago they could have thrown one.)
      hooks.weather.notice(desk.me('duck')); await desk.play(40 * SECOND);
      await heldOut('bit');
      await over();
      assert.equal(gifts()[how], 1);
      desk.runtime.setCompanion('duck', { activity: 'normal' }); desk.mouse.out();
      const from = desk.world.now, { throws: before } = hooks.weather.throws();
      await on(() => hooks.weather.throws().throws > before, { asks: null });
      assert.ok(desk.world.now - from > 10 * SECOND, `${how}: after ${desk.world.now - from} ms`);
    }
  } finally { Object.assign(throws, had); }
});

test('with less motion it only crumbles, and so it does while the host holds everybody still', async () => {
  for (const still of [() => holdIdle(true), () => desk.runtime.setCompanion('bit', { does: { weather: false } })]) {
    await starts('bit', 'itself');
    await heldOut('bit');
    still();
    await over();
    assert.equal(gifts().crumbled, 1);
    assert.deepEqual(leftOn(desk.me('bit')), []);
  }
});

// One throw at a time on a page. Whoever has the idea to throw it at somebody hasn't begun yet, and somebody else is quicker.
const { teases } = SNOW_WEATHER, QUICKER = {
  'a fight': async () => { assert.ok(fights(desk.me('clawd'), desk.me('chrome'))); await on(() => fighters()); },
  'a fight that somebody chose': async () => { desk.runtime.showMe.play('clawd', 'weather', { with: 'chrome', what: 'fight' }); await desk.play(1); },
  'a throw at the pointer': async () => { Object.assign(teases, { again: 0, looksFor: 0, free: 0, near: [0, 999] }); await on(() => hooks.weather.thrower() === desk.me('clawd'), { asks: ['clawd'], most: 200 }); },
};
for (const [what, begins] of Object.entries(QUICKER)) test(`${what} that begins while it has the idea is the only one: the ball becomes something else`, async () => {
  const had = { ...teases };
  try {
    await page({ bit: 700, duck: 1050, clawd: 260, chrome: 480 }, { up: 50 });
    await heldOut('bit');
    await on(() => gift() && desk.me('bit').pose.eyes === 'wide');
    const { throws: was } = hooks.weather.throws();
    await begins();
    assert.ok(gift().held && desk.me('bit').pose.eyes === 'wide', 'it still has the idea');
    await on(() => !balls() && people().every(me => me.idle), { most: 90 * SECOND });
    assert.equal(hooks.weather.throws().throws, was);
    assert.deepEqual([gifts().somebody, gifts().snowman + gifts().itself + gifts().crumbled], [0, 1], JSON.stringify(gifts()));
    for (const me of people()) assert.deepEqual(leftOn(me), [], me.design.id);
  } finally { Object.assign(teases, had); }
});

// It has wound up already, and whoever that was for is gone: from where its hand is by then the ball goes on, up onto its own head or down into the snow.
for (const how of ['itself', 'snowman']) test(`the one it is about to throw it at is sent off, at every tenth of a second of that: the ball goes on from where it is (${how})`, async () => {
  // (So large that they have it in their hand.)
  for (const [id, size] of Object.entries({ chrome: 0, ghost: 0, zeus: 2, tux: 2, santa: 2 })) for (let ms = 100, there = true; there; ms += 100) {
    await starts(id, how, { with: { duck: 1050 }, up: 50, sizes: { [id]: size } });
    const me = desk.me(id), why = `${id} after ${ms} ms`;
    await heldOut(id); desk.mouse.out();
    await on(() => hooks.weather.thrower() === me);
    await desk.play(ms);
    // (It is in the air: the last one of these was the last moment before that.)
    there = !!gift()?.held && hooks.weather.throws().throws === 0;
    if (!there) { assert.ok(ms > 400, why); break; }
    let was = { ...theOne(), arms: [me.pose.armL, me.pose.armR] }, leaps = 0, jerks = 0;
    desk.runtime.setOnScreen('duck', false);
    await on(() => !gift()?.held, { each: () => {
      if (!gift()?.held) return;
      const now = { ...theOne(), arms: [me.pose.armL, me.pose.armR] };
      leaps = Math.max(leaps, Math.hypot(now.x - was.x, now.y - was.y) / S);
      now.arms.forEach((arm, k) => { if (typeof arm === 'number' && typeof was.arms[k] === 'number') jerks = Math.max(jerks, Math.abs(arm - was.arms[k])); });
      was = now;
    } });
    assert.ok(leaps < 3.5, `${why}: it leaps by ${leaps} units`);
    assert.ok(jerks < 0.6, `${why}: its arm turns by ${jerks} in a frame`);
    await on(() => !balls() && gifts()[how] === 1, { most: 10 * SECOND });
  }
});

// ---------- interrupted ----------
const middle = ({ l, r, t, b }) => ({ x: (l + r) / 2, y: (t + b) / 2 });
const CUTS = {
  'picked up': async me => { assert.equal(desk.mouse.press(middle(me.bbox)), me.design.id); await desk.mouse.moves([{ x: me.x + 30, y: TOP - 60, ms: 60 }]); return async () => { await desk.mouse.moves([{ x: 900, y: 460, ms: 200 }]); desk.mouse.up(); }; },
  'about something else': me => { desk.runtime.commands.run(me, async () => {}); },
  'sent off': me => { desk.runtime.setOnScreen(me.design.id, false); return async () => { await desk.play(3 * SECOND); desk.runtime.setOnScreen(me.design.id, true); await desk.play(SECOND); }; },
  'its window gone': () => { desk.let([[]]); },
  'snowballs switched off': () => { desk.choose({ balls: false }); return () => desk.choose({ balls: true }); },
};
for (const how of Object.keys(WAYS)) test(`whatever comes in between, at every tenth of a second of it (${how}): the ball bursts where it is, its snow comes down there, and nothing is left on anybody`, async () => {
  const cuts = Object.entries(CUTS);
  let burst = 0;
  for (const id of ['bit', 'snail']) for (let n = 0, ends = false; !ends; n++) {
    const [what, cut] = cuts[n % cuts.length], why = `${id}, ${what} after ${n / 10} s`;
    await starts(id, how);
    const me = desk.me(id);
    await on(() => gift(), { asks: [id] });
    // (Until it is over with the ball: what comes then is a snowman being built, a throw's flight or a laugh, and has its own tests.)
    for (const from = desk.world.now; desk.world.now < from + n * 100;) { if (!gift()) break; await desk.play(1); }
    ends = !gift();
    if (ends || n > 60) break;
    const its = gift(), { units, held } = its, snow = watched(), flies = held === null || held === false;
    // (In the air on its way to somebody it goes on, or it doesn't matter to it.)
    const then = await cut(me);
    await desk.play(1);
    if (!flies) {
      assert.equal(!!gift(), false, why); burst++;
      if (what === 'snowballs switched off') assert.equal(hooks.weather.gifts(), null, why); else assert.ok(gifts().burst <= 1, why);
      // (Not where the window is gone; and a companion that lands or lands again treads on some.)
      if (what === 'about something else') same(units, snow.look(), why);
    }
    await then?.();
    await on(() => !balls() && people().every(one => !leftOn(one).length), { most: 40 * SECOND });
    assert.equal(balls(), 0, why);
  }
  assert.ok(burst >= 25, `${burst} times`);
});

for (const [how, what] of Object.entries({ 'held out': 'makes one of their own out of a hill while somebody holds one out: that one bursts, its snow is where it was, and nobody hops for joy', 'on its way out': 'does so before it is held out: the same', taken: 'takes it: then whoever made it does' })) test(`the person ${what}`, async () => {
  for (const id of ['bit', 'snail', 'tux']) {
    await page({ [id]: 500 }, { holds: 20 * SECOND, lies: 8 });
    const me = desk.me(id);
    // (A hill that came there only now takes nothing for a moment: things.js.)
    await on(() => desk.hills().some(({ parts: [box] }) => box.y < TOP && box.x < 1190 && box.x + box.width > 1220)); await desk.play(300);
    if (how === 'on its way out') await on(() => desk.ball(), { asks: [id] }); else { await heldOut(id); await desk.play(300); }
    // (In the one frame in which the snow sank it has no place to press.)
    if (how !== 'taken') await on(() => desk.hills().some(({ parts }) => parts.some(box => box.y < TOP - 14 && box.x < 1200 && box.x + box.width > 1200)), { asks: [id] });
    const { units } = desk.ball().offer, snow = watched();
    if (how === 'taken') assert.deepEqual(await desk.grab(), { thing: 'snowball' }, id);
    else {
      assert.match(desk.mouse.press({ x: 1200, y: TOP - 14 }).thing, /^snow-/, id);
      desk.mouse.to({ x: 1210, y: TOP - 14 });             // (all in one frame: what comes to lie anywhere is only what the other one was made of)
      same(units, snow.look(), id);
    }
    assert.deepEqual([desk.ball().state, balls()], ['inHand', 1], id);
    let hops = 0;
    await on(() => me.idle, { each: () => { hops += me.jump > 0.5; } });
    assert.equal(hops > 3, how === 'taken', `${id}: in the air in ${hops} frames`);
    assert.deepEqual([gifts().held, leftOn(me)], [1, []], id);
    desk.mouse.up();
  }
});

// ---------- only of snow that can be seen ----------
// Those there are asked for so long, and whoever makes a ball stands beside snow that is drawn.
async function never(ms, why, each = () => {}) { await assert.doesNotReject(on(() => false, { asks: null, most: ms, each: () => { each(); if (balls()) throw new Error(`${why}: there is a ball`); } }).catch(e => { if (!/^still waiting/.test(e.message)) throw e; })); }
test('nobody makes one at the bottom of the screen where no snow lies, though it snows and lies elsewhere', async () => {
  for (const id of ['bit', 'snail', 'clawd']) {
    await page({ [id]: 700 }, { falls: true, up: -10 });
    desk.runtime.setCompanion(id, { size: 0 });
    desk.world.place(id, 'floor', 1500); await desk.play(200);
    const floor = desk.me(id).anchor.ledge, bare = () => { for (let x = S / 2; x < 1600; x += S) hooks.weather.take(floor, x, 99); };
    bare(); await desk.play(SECOND);
    // (It would go up to the window for the first one: not what this is about.)
    SNOW_WEATHER.offers.climbs = 0;
    try { rests(id); await never(30 * SECOND, id, bare); } finally { SNOW_WEATHER.offers.climbs = 2; }
  }
});

test('nor of snow that isn\'t drawn there: so little that it can\'t be seen, or only on the way to being there', async () => {
  for (const id of ['bit', 'snail']) {
    await page({ [id]: 700 }, { lies: 0.65, falls: true });
    await never(20 * SECOND, `${id}, a little of it`, () => { for (let x = 202; x < 1400; x += S) desk.take(x, Math.max(0, desk.depth(x) - 0.65)); });
    assert.ok(desk.depth(700) >= playing.deep, 'there is some');
    // The moment it is there it isn't drawn yet.
    await page({ [id]: 700 }, { lies: 0.65, falls: true });
    await desk.lie(4);
    let before = 0;
    await on(balls, { asks: [id], each: () => { if (!balls()) before = hooks.weather.drawnAt(LEDGE, desk.me(id).x + 30); } });
    assert.ok(before >= playing.shows, `drawn ${before} units high as it made one`);
  }
});

test('gone just as it bends down for it: it looks at the bare ground and stands up again, without a ball, and that counts as none', async () => {
  for (const id of ['bit', 'ghost', 'snail']) {
    await page({ [id]: 700 });
    const me = desk.me(id), { gen } = me, bare = () => { for (let x = 202; x < 1400; x += S) desk.take(x, 99); };
    await on(() => me.gen !== gen && [...doing.keys()].includes(me) && hooks.weather.midst(me), { asks: [id] });
    let looks = 0;
    bare();
    await on(() => me.idle, { each: () => { bare(); assert.equal(balls(), 0, id); looks += me.pose.eyes === 'down'; } });
    assert.ok(looks > 5, `${id}: it looks down in ${looks} frames`);
    assert.deepEqual([gifts().held, leftOn(me)], [0, []], id);
    // And as soon as there is some again it makes one for the pointer that still rests there.
    await desk.lie(); const from = desk.world.now;
    await heldOut(id);
    assert.ok(desk.world.now - from < 10 * SECOND, `${id}: after ${desk.world.now - from} ms`);
  }
});

// ---------- the person's own ----------
test('a small one of the person\'s still lies there after four minutes, and as long as it does nobody gives them another', async () => {
  await page({ bit: 1000 });
  desk.mouse.to({ x: 5, y: 5 });
  await desk.aBall();
  assert.deepEqual(await desk.grab(), { thing: 'snowball' });
  for (let x = 520; x < 760; x += S) desk.take(x, 99);        // (on bare ground it stays a ball)
  await desk.mouse.moves([{ x: 640, y: 400, ms: 300 }, { x: 640, y: TOP - 6 * S, ms: 200 }]); await desk.play(300);
  desk.mouse.up();
  await on(() => desk.ball()?.state === 'lying');
  await desk.play(500);
  const its = desk.ball();
  assert.ok(its.r <= own.lies.from);
  desk.every = 100;
  for (const end = desk.world.now + 4 * MINUTE; desk.world.now < end;) {
    const me = desk.me('bit');
    if (distanceTo(me, desk.mouse.at) > 80 || desk.world.now % 5000 < 100) rests('bit', { far: 58 + (desk.world.now % 3) });
    asks(); await desk.play(1);
    assert.equal(desk.ball(), its); assert.equal(snowballs().length, 0);
  }
  assert.deepEqual([its.state, gifts().held], ['lying', 0]);
  // It is thrown away: then somebody makes one.
  await desk.grab(); await desk.mouse.moves([{ x: 640, y: 300, ms: 200 }, { x: 760, y: 260, ms: 80 }]); desk.mouse.up();
  await on(() => !desk.ball(), { most: 10 * SECOND });
  desk.every = 32; await desk.lie(); rests('bit');
  await heldOut('bit');
});
