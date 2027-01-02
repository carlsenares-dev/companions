// Snowballs at each other (engine/weather/throws.js): who throws one at whom and when, that it gets there and nowhere it shouldn't, what the one it hits does then, and that nothing is left of it on anybody. In the
// real runtime with the real snow.   node --test tools/weather-throws.test.mjs
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { designs, ids } from './lib/live.mjs';
import { leftOn } from './lib/left-on.mjs';
import { snowballDesk } from './lib/snowball-desk.mjs';
import { pace } from '../engine/activity.js';
import { isCurrent } from '../engine/core.js';
import { handless, middleOf } from '../engine/abilities/snowballfight.js';
import { eyesOn } from '../engine/pointer-moves.js';
import { hooks } from '../engine/hooks.js';
import { props } from '../engine/stage.js';
import { SNOW_WEATHER } from '../engine/weather/snow.js';

const S = 4, SECOND = 1000, MINUTE = 60 * SECOND, { throws } = SNOW_WEATHER, HAD = { ...throws };
// Three windows, the middle one higher, with room between them.
const WINDOWS = [[80, 560, 460, 760], [640, 1040, 320, 640], [1200, 1540, 520, 800]];
// For all but what is about time: somebody throws as soon as somebody can, always a small one, and nobody throws one back.
const SOON = { again: [300, 300], turns: 0, free: 500, more: [0, 0], looksFor: 100, middle: 0, back: 0 };
let desk = null, doing = new Map(), log = [];
afterEach(async () => {
  const wrong = desk?.errors ?? [];
  await desk?.close(); desk = null; pace.gatherings = 'normal';
  Object.assign(throws, HAD);
  assert.deepEqual(wrong.map(String), []);
});
// They stand there, each { id: [on, x] }, and do nothing by themselves but what they are asked here in every frame as anybody who rests is (`plays`). No pointer is there and nobody at the computer, so no ball is for
// the person; and all of the snow is there from the start.
const page = async (who, { how = SOON, ...more } = {}) => {
  await desk?.close(); desk = null;
  Object.assign(throws, HAD, how); doing = new Map(); log = [];
  desk = await snowballDesk(Object.keys(who), { every: 32, windows: WINDOWS, ...more, host: { idle: () => Infinity, ...more.host } });
  for (const [id, [on, x]] of Object.entries(who)) desk.world.place(id, on, x);
  desk.mouse.out(); await desk.play(200);
  return desk;
};
const TWO = { clawd: ['w0:top', 460], chrome: ['w1:top', 760] };
const people = () => desk.runtime.inspect.cast;
const seen = () => { const { throws = 0, hits = 0, misses = 0, exchanges = 0 } = hooks.weather?.throws?.() ?? {}; return { throws, hits, misses, exchanges }; };
// The balls in the air. (Without hands one pushes it together beside its feet first.)
const flying = () => [...props].filter(o => o.kind === 'snowball' && !o.held && o.drawFront && Math.hypot(o.x - o.owner.x, o.y - o.owner.y) > 12 * S);
const asks = (only = null) => {
  for (const me of people()) {
    const its = doing.get(me), { id } = me.design;
    if ((only && !only.includes(id)) || me.moving || !me.anchor || !me.idle || (its && isCurrent(its))) continue;
    const script = hooks.weather?.notice?.(me);
    if (script) desk.runtime.commands.run(me, async g => { doing.set(me, g); log.push({ by: id, at: desk.world.now }); try { await script(g); } finally { if (doing.get(me) === g) doing.delete(me); } });
  }
};
// Plays on until that is so (true), or for so long at most, with everybody (or those) asked all the while.
async function on(ms, there = () => false, { only = null, each = () => {} } = {}) {
  for (const end = desk.world.now + ms; desk.world.now < end;) { asks(only); await desk.play(desk.every); each(); if (there()) return true; }
  return false;
}
const untilThrown = (ms = 20 * SECOND, more) => { const { throws } = seen(); return on(ms, () => seen().throws > throws, more); };
// Until all of it is over, without anybody beginning another one.
const over = async (ms = 30 * SECOND) => { await desk.play(200); await desk.until(() => !doing.size && !flying().length && people().every(me => me.idle), ms); };
const looksAt = (me, p) => { const it = { ...me, pose: {} }; eyesOn(it, p); return it.pose.eyes; };

test('up to a higher window, down to a lower one and along: it goes in one arc, comes down on that one, and whoever threw it looks at it from the first moment on', async () => {
  // (The snail lets go low down: at somebody much nearer below its window the ball would fall onto that window's corner.)
  for (const [a, b, who] of [[['w0:top', 460], ['w1:top', 760], ['clawd', 'chrome']], [['w1:top', 960], ['w2:top', 1240], ['ghost', 'cat']], [['w1:top', 1000], ['floor', 1185], ['snail', 'tux']], [['floor', 600], ['w0:top', 480], ['tux', 'docker']], [['w2:top', 1250], ['w1:top', 960], ['capybara', 'clippy']]]) {
    const [by, at] = who;
    await page({ [by]: a, [at]: b });
    const me = desk.me(by), it = desk.me(at), wrong = new Set(), way = [];
    desk.every = 16;
    await on(20 * SECOND, () => doing.size, { only: [by] });
    const probe = { kind: 'probe', drawFront() { const ball = flying()[0]; if (doing.has(me) && seen().throws === 0 && me.pose.eyes !== looksAt(me, middleOf(it))) wrong.add(me.pose.eyes); if (ball) way.push([ball.x, ball.y]); } };
    props.add(probe);
    await on(10 * SECOND, () => seen().hits || seen().misses, { only: [] });
    props.delete(probe);
    assert.deepEqual([seen(), [...wrong]], [{ throws: 1, hits: 1, misses: 0, exchanges: 0 }, []], who.join(' at '));
    // Up and down again only once, never in a leap.
    const turns = way.slice(2).filter(([, y], k) => (y - way[k + 1][1]) * (way[k + 1][1] - way[k][1]) < 0).length, leap = Math.max(...way.slice(1).map(([x, y], k) => Math.hypot(x - way[k][0], y - way[k][1]) / S));
    assert.ok(turns <= 1 && leap < 6, `${who}: turns ${turns} times, ${leap} units in a frame`);
    assert.ok(way.length > 15, `${who}: ${way.length} frames`);
    await over();
    assert.deepEqual([leftOn(me), leftOn(it), desk.left().length], [[], [], 0], who.join(' at '));
  }
});

test('what is offered to do is told apart by its name, which stays when it goes on only for as long as the thrower can be seen: the gallery finds a throw by it', async () => {
  await page(TWO);
  let script = null;
  await desk.until(() => (script = hooks.weather.notice(desk.me('clawd'))), 20 * SECOND);
  assert.equal(script?.name, 'throwsOne');
});
test('half a minute to a minute after the last one was over, at the page\'s pace, and never where nobody gets together', async () => {
  const waits = [];
  await page({ ...TWO, bit: ['w2:top', 1240] }, { how: { back: 0, middle: 0 } });
  let from = desk.world.now;
  for (let k = 0; k < 5; k++) {
    assert.ok(await untilThrown(2 * MINUTE), `no ${k + 1}th one`);
    waits.push(log.at(-1).at - from);
    await over(); from = desk.world.now;
    desk.take(460, 0);
    await desk.lie();
  }
  for (const [k, ms] of waits.entries()) assert.ok(ms >= throws.again[0] - 1500 && ms <= throws.again[1] + throws.turns + 1500, `the ${k + 1}th after ${ms} ms`);
  assert.ok(Math.max(...waits) - Math.min(...waits) > 2 * SECOND, `each after another while: ${waits}`);
  assert.ok(new Set(log.map(({ by }) => by)).size > 1, 'not always the same one');
  await page(TWO); pace.gatherings = 'never';
  assert.equal(await untilThrown(), false);
});

test('not while the person works nor for four seconds and some more after that, but in the short pauses of somebody who types now and then; moving the pointer is no work', async () => {
  const how = { ...SOON, free: HAD.free, more: HAD.more };
  await page(TWO, { how, host: { idle: () => 0 } });
  const types = async (ms, every) => { let next = desk.world.now + every; desk.hears({ type: 'key' }); return untilThrown(ms, { each: () => { if (desk.world.now > next) { next = desk.world.now + every; desk.hears({ type: 'key' }); } } }); };
  assert.equal(await types(30 * SECOND, 3.5 * SECOND), false, 'typing');
  assert.equal(await types(60 * SECOND, 9 * SECOND), true, 'a key every nine seconds');
  await over();
  desk.hears({ type: 'key' });
  const from = desk.world.now;
  log = [];
  await on(30 * SECOND, () => log.length);
  const after = log[0]?.at - from;
  assert.ok(after >= throws.free + throws.more[0] && after <= throws.free + throws.more[1] + SECOND, `${after} ms after the last key`);
  await page(TWO, { how });
  assert.equal(await untilThrown(20 * SECOND, { each: () => desk.mouse.to({ x: 800 + 60 * Math.sin(desk.world.now / 300), y: 820 }) }), true, 'the pointer goes about');
});

// (The runtime takes that back from whoever it hasn't come to.)
const evil = me => { me.evil = { until: Infinity, chased: new Set() }; };
test('only at one that is there for it: not at Still, asleep, evil, in a hand, with others, or for whom the snow is switched off', async () => {
  const never = async (what, does, more, each = () => {}) => { await page(TWO, more); const me = desk.me('chrome'); does(me); each(me); assert.equal(await untilThrown(6 * SECOND, { only: ['clawd'], each: () => each(me) }), false, what); };
  await never('at Still', () => desk.runtime.setCompanion('chrome', { activity: 'still' }));
  await never('asleep', me => { me.sleeping = true; });
  await never('evil', () => {}, {}, evil);
  await never('its switch', () => desk.runtime.setCompanion('chrome', { does: { weather: false } }));
  for (const how of ['no', 'busy']) await never(how, () => {}, { host: { hittable: () => how } });
  await page(TWO); assert.equal(await untilThrown(6 * SECOND, { only: ['clawd'] }), true, 'else it does');
});

test('and only by one that stands in the snow and is free: not out of it, not evil, not where that is switched off for it', async () => {
  const never = async (what, does, each = () => {}) => { await page(TWO); const me = desk.me('clawd'); does(me); each(me); assert.equal(await untilThrown(6 * SECOND, { only: ['clawd'], each: () => each(me) }), false, what); };
  await never('no snow there', () => { for (let x = 380; x < 540; x += 4) for (let k = 0; k < 8; k++) desk.take(x, 1); });
  await never('evil', () => {}, evil);
  await never('its switch', () => desk.runtime.setCompanion('clawd', { does: { weather: false } }));
});

test('at one that stands out of the snow, too, and at one that sits up on something', async () => {
  await page(TWO);
  for (let x = 660; x < 860; x += 4) for (let k = 0; k < 8; k++) desk.take(x, 1, 1);
  assert.equal(await untilThrown(20 * SECOND, { only: ['clawd'] }), true);
});

test('at most 170 units away, and not at one right beside it; the same one not twice within a minute', async () => {
  await page({ clawd: ['w0:top', 100], chrome: ['w2:top', 1240] });
  assert.equal(await untilThrown(6 * SECOND), false, 'too far');
  // (Two windows side by side, one a little higher.)
  for (const [x, does] of [[590, false], [680, true]]) {
    await page({ clawd: ['w0:top', 540], chrome: ['w1:top', x] }, { windows: [WINDOWS[0], [564, 1040, 440, 640]] });
    assert.equal(await untilThrown(6 * SECOND), does, does ? 'far enough' : 'too near');
  }
  await page(TWO, { how: SOON });
  const at = [];
  for (let k = 0; k < 4; k++) { if (!await untilThrown(2 * MINUTE, { only: ['clawd'] })) break; at.push(desk.world.now); await over(); await desk.lie(); }
  assert.equal(at.length, 4);
  for (let k = 1; k < at.length; k++) assert.ok(at[k] - at[k - 1] >= throws.same, `${at[k] - at[k - 1]} ms`);
});

test('two near each other in the same snow leave it to the fight; far apart there they throw', async () => {
  await page({ clawd: ['w0:top', 200], chrome: ['w0:top', 440] });
  assert.equal(await untilThrown(6 * SECOND), false);
  await page({ clawd: ['floor', 200], chrome: ['floor', 760] }, { windows: [WINDOWS[2]] });
  assert.equal(await untilThrown(), true);
});

test('its way stays 20 units clear of the pointer, wherever that is, also behind its goal: over it, or not at all', async () => {
  let thrown = 0;
  for (const [x, y] of [[600, 380], [620, 300], [560, 420], [700, 240], [760, 200], [800, 280], [860, 300], [960, 280], [640, 180], [500, 330]]) {
    await page(TWO, { host: { idle: () => 0 } });
    desk.mouse.to({ x, y });
    let least = Infinity;
    desk.every = 16;
    if (await untilThrown(4 * SECOND, { only: ['clawd'] })) {
      thrown++;
      for (let k = 0; k < 200 && flying().length; k++) { for (const ball of flying()) least = Math.min(least, Math.hypot(ball.x - x, ball.y - y) / S); await desk.play(16); }
    }
    assert.ok(least >= throws.clear, `${least} units from a pointer at ${x}, ${y}`);
  }
  assert.ok(thrown >= 2 && thrown < 10, `${thrown} of 10 thrown`);
});

test('nor does it come near the pointer when it flies past its goal', async () => {
  let thrown = 0;
  for (const [x, y] of [[1090, 330], [1110, 420], [1130, 480], [1060, 260], [1100, 600], [900, 840]]) {
    const d = { free: true };
    await page({ clawd: ['w0:top', 540], chrome: ['w1:top', 1030] }, { host: { idle: () => 0, wraps: ({ hittable }) => ({ hittable: me => (d.free ? hittable(me) : 'busy') }) } });
    desk.mouse.to({ x, y });
    desk.every = 16;
    if (!await untilThrown(4 * SECOND, { only: ['clawd'] })) continue;
    thrown++; d.free = false;
    await on(4 * SECOND, () => !flying().length, { only: [] });
    assert.equal(seen().misses, 1, `it fell apart near the pointer at ${x}, ${y}`);
  }
  assert.ok(thrown >= 1 && thrown < 6, `${thrown} of 6 thrown`);
});

test('a pointer that comes into its way: the ball falls apart before it gets there', async () => {
  await page(TWO, { host: { idle: () => 0 } });
  desk.mouse.to({ x: 300, y: 840 });
  desk.every = 16;
  assert.ok(await untilThrown(20 * SECOND, { only: ['clawd'] }));
  await desk.play(150);
  const [ball] = flying();
  desk.mouse.to({ x: ball.x + 60, y: ball.y - 10 });
  await desk.play(48);
  assert.deepEqual([flying().length, seen().hits], [0, 0]);
  await over();
  assert.deepEqual([leftOn(desk.me('clawd')), leftOn(desk.me('chrome'))], [[], []]);
});

test('not through a window that is in front of both, but in front of one of theirs', async () => {
  await page(TWO, { windows: [...WINDOWS, [570, 636, 60, 860]] });
  assert.equal(await untilThrown(6 * SECOND), false, 'a window between them');
  await page({ clawd: ['floor', 600], chrome: ['w1:top', 760] });
  assert.equal(await untilThrown(20 * SECOND, { only: ['clawd'] }), true, 'up past the window that one stands on');
});

test('ahead of one that walks, and it is hit on its way; for that always a small one', async () => {
  // (Whoever throws here would throw a middle one at any of these if it stood there.)
  for (const [by, at, from, to] of [['chrome', 'tux', 660, 1020], ['capybara', 'clawd', 1020, 660], ['ghost', 'bit', 660, 1020]]) {
    await page({ [by]: ['w0:top', 460], [at]: ['w1:top', from] }, { how: { ...SOON, middle: 1 } });
    const it = desk.me(at), ledge = it.anchor.ledge, x1 = ledge.geom().x1;
    const { travelTo } = await import('../engine/travel.js');
    desk.runtime.commands.run(it, g => travelTo({ ledge, dx: to - x1, rest: 'stand' }, g, 'walk'));
    await desk.play(200);
    desk.every = 16;
    let large = 0;
    assert.ok(await untilThrown(8 * SECOND, { only: [by], each: () => { for (const { kind, r } of props) if (kind === 'snowball') large = Math.max(large, r ?? 0); } }), at);
    const { x } = it, seenAt = flying()[0]?.x;
    assert.ok(!it.anchor, `${at} walks`);
    await on(3 * SECOND, () => seen().hits || seen().misses, { only: [] });
    assert.deepEqual([seen().hits, large], [1, 0], `${at}: ${x} ${seenAt}`);
    assert.ok((it.x - x) * (to - from) > 0, `${at} went on until then`);
    await over();
    assert.deepEqual([leftOn(it), !!it.anchor], [[], true], at);
  }
});

test('one that can\'t be hit any more by then, or has gone: the ball flies on and leaves its snow on the next edge below', async () => {
  for (const [what, goes] of [['with others now', d => { d.free = false; }], ['picked up', () => { const me = desk.me('chrome'); desk.mouse.to(middle(me)); assert.equal(desk.mouse.down(), 'chrome'); desk.mouse.to({ x: 900, y: 90 }); }], ['put elsewhere', () => desk.world.place('chrome', 'w2:top', 1400)]]) {
    const d = { free: true };
    await page(TWO, { host: { wraps: ({ hittable }) => ({ hittable: me => (d.free ? hittable(me) : 'busy') }) } });
    desk.every = 16;
    // (Where it's as deep as it can be nothing more stays.)
    for (let x = 640; x < 1040; x += 4) desk.take(x, 1, 1);
    assert.ok(await untilThrown(20 * SECOND, { only: ['clawd'] }));
    await desk.play(64);
    const [ball] = flying();
    let before = 0;
    goes(d);
    await on(4 * SECOND, () => seen().hits || seen().misses, { only: [], each: () => { if (!seen().misses) before = desk.snow(640, 1040, 1); } });
    assert.deepEqual([seen().hits, seen().misses], [0, 1], what);
    assert.ok(ball.x > 700, `${what}: past where that stood`);
    assert.ok(desk.snow(640, 1040, 1) - before > 0.5, `${what}: its snow lies there, ${desk.snow(640, 1040, 1) - before}`);
    // It looks after it and lets its head sink.
    const eyes = new Set(), me = desk.me('clawd');
    await on(3 * SECOND, () => !doing.size, { only: [], each: () => eyes.add(me.pose.eyes) });
    assert.ok(eyes.has('down'), `${what}: ${[...eyes]}`);
    desk.mouse.up();
    await over();
    assert.deepEqual([leftOn(me), desk.left().length], [[], 0], what);
  }
});

test('the one it hits looks at who that was, and that one looks as if it had been nobody; it has laughed before', async () => {
  for (const [by, at] of [['clawd', 'chrome'], ['ghost', 'bit']]) {
    await page({ [by]: TWO.clawd, [at]: TWO.chrome });
    const me = desk.me(by), it = desk.me(at);
    desk.every = 16;
    assert.ok(await untilThrown(20 * SECOND, { only: [by] }));
    await on(4 * SECOND, () => seen().hits, { only: [] });
    let looks = 0, hops = 0, up = false, caught = false;
    await on(20 * SECOND, () => !doing.size && it.idle, { only: [], each: () => {
      const high = me.jump > 1.2 * me.s; if (high && !up) hops++; up = high;
      if (!it.idle && it.pose.eyes === looksAt(it, middleOf(me))) looks += 16;
      caught ||= looks > 0 && hops >= 3 && me.pose.eyes === 'closed' && me.jump === 0;
    } });
    // (For a third of a second it looks to that side after any ball.)
    assert.ok(looks > 600, `${at} looks at ${by} for ${looks} ms`);
    assert.ok(hops >= throws.laughs, `${by} laughs: ${hops}`);
    assert.ok(caught, `${by} looks away`);
    await over();
    assert.deepEqual([leftOn(me), leftOn(it), desk.ball()], [[], [], null]);
  }
});

test('to and fro three times at most, each at who threw the last one, and none of them at the pointer', async () => {
  await page(TWO, { how: { ...SOON, back: 1 }, host: { idle: () => 0 } });
  desk.mouse.to({ x: 300, y: 700 });
  const by = [];
  let had = 0, ball = 0;
  assert.ok(await untilThrown(20 * SECOND));
  await on(60 * SECOND, () => !doing.size && !flying().length && people().every(me => me.idle) && !hooks.weather.throws().busy, { only: [], each: () => { for (const o of flying()) if (!by.includes(o)) by.push(o); had = Math.max(had, flying().length); ball += !!desk.ball(); } });
  const first = by[0].owner.design.id, second = first === 'clawd' ? 'chrome' : 'clawd';
  assert.deepEqual([by.map(o => o.owner.design.id), had, ball], [[first, second, first], 1, 0]);
  assert.deepEqual([seen().throws, seen().exchanges], [3, 1]);
  await over();
  for (const me of people()) assert.deepEqual(leftOn(me), []);
  // By chance only every second time; and not at all where that is switched off, or for one at Still.
  await page(TWO, { how: { ...SOON, back: 0 } }); await untilThrown(); await over(); assert.equal(seen().throws, 1);
});

test('one that stands where no snow can be seen has nothing to throw back: it only looks at who that was, also where so little lies that none is drawn', async () => {
  for (const at of ['chrome', 'bit']) for (const left of [0, 0.3]) {
    await page({ clawd: TWO.clawd, [at]: TWO.chrome }, { how: { ...SOON, back: 1, most: 2 } });
    const it = desk.me(at), bare = () => { for (let x = 642; x < 1040; x += 4) { desk.take(x, 9, 1); if (left) hooks.weather.put(it.anchor.ledge, x, left); } };
    bare();
    assert.ok(await untilThrown(20 * SECOND, { only: ['clawd'], each: bare }));
    await on(4 * SECOND, () => seen().hits, { only: [] });
    let looks = 0;
    await on(12 * SECOND, () => false, { only: [], each: () => { bare(); looks += it.idle ? 0 : it.pose.eyes === looksAt(it, middleOf(desk.me('clawd'))); assert.ok(![...props].some(o => o.kind === 'snowball' && o.owner === it), `${at}: it has a ball`); } });
    assert.ok(looks > 10, `${at} looks at it: ${looks}`);
    assert.deepEqual([seen().throws, seen().hits, seen().exchanges], [1, 1, 0]);
    await over();
    for (const me of people()) assert.deepEqual(leftOn(me), []);
  }
});

test('whatever they do to each other, the person\'s ball hits as if it hadn\'t been, and only that one is thrown back at the pointer', async () => {
  await page(TWO, { how: { ...SOON, same: 0 }, host: { idle: () => 0 } });
  const it = desk.me('chrome');
  for (let k = 0; k < 4; k++) { assert.ok(await untilThrown(20 * SECOND, { only: ['clawd'] })); await on(4 * SECOND, () => seen().hits > k, { only: [] }); if (k < 3) { await over(); await desk.lie(); } }
  assert.equal(seen().hits, 4, 'it never ducks for them');
  assert.equal(it.sink, 0);
});

test('now and then a middle one, only at one that stands: that is bowled over', async () => {
  for (const [by, at] of [['chrome', 'tux'], ['capybara', 'clawd'], ['ghost', 'bit']]) {
    await page({ [by]: TWO.clawd, [at]: TWO.chrome }, { how: { ...SOON, middle: 1 } });
    const it = desk.me(at), me = desk.me(by), before = desk.snow(80, 560);
    let r = 0, over1 = 0;
    assert.ok(await untilThrown(20 * SECOND, { only: [by], each: () => { for (const o of props) if (o.kind === 'snowball' && o.r) r = Math.max(r, o.r); } }));
    assert.ok(r * S / it.s >= SNOW_WEATHER.hits.middle && r * S / it.s < SNOW_WEATHER.hits.large, `${by}: ${r} units`);
    if (!handless(me)) assert.ok(desk.snow(80, 560) < before, 'of the snow there');
    await on(4 * SECOND, () => seen().hits, { only: [] });
    await on(1500, () => false, { only: [], each: () => { over1 = Math.max(over1, Math.abs(it.rot)); } });
    assert.ok(over1 > 1, `${at} falls over: ${over1}`);
    await over();
    assert.deepEqual([leftOn(me), leftOn(it), desk.left().length], [[], [], 0]);
  }
});

test('not with less motion, without snowballs, or without snow', async () => {
  const never = async what => { assert.equal(await untilThrown(6 * SECOND), false, what); }, had = globalThis.matchMedia;
  try {
    globalThis.matchMedia = () => ({ matches: true, addEventListener() {}, removeEventListener() {} });
    await page(TWO); await never('less motion');
  } finally { if (had) globalThis.matchMedia = had; else delete globalThis.matchMedia; }
  await page(TWO); desk.choose({ balls: false }); await never('no snowballs');
  await page(TWO); desk.choose({ kind: 'off' }); await never('no weather');
});

test('no snowballs, no weather or another size: a ball in the air is gone at once', async () => {
  for (const [what, does] of [['no snowballs', () => desk.choose({ balls: false })], ['no weather', () => desk.choose({ kind: 'off' })], ['another size', () => desk.runtime.setOptions({ size: 6 })]]) {
    await page(TWO);
    desk.every = 16;
    assert.ok(await untilThrown(20 * SECOND, { only: ['clawd'] }));
    await desk.play(100);
    assert.equal(flying().length, 1);
    does(); await desk.play(48);
    assert.equal(flying().length, 0, what);
    await over();
    assert.deepEqual(people().flatMap(leftOn), [], what);
  }
});

test('one that builds a snowman isn\'t thrown at, and a ball that is on its way already flies past it', async () => {
  const builds = me => { const script = hooks.weather.builds(me, null, true); assert.ok(script); desk.runtime.commands.run(me, async g => { await script(g); }); };
  // (Nobody builds one before it has snowed for a while.)
  const snowed = async () => { await page(TWO); desk.world.pass(SNOW_WEATHER.building.first + 10 * SECOND); await desk.play(100); await desk.lie(); };
  await snowed();
  builds(desk.me('chrome')); await desk.play(100);
  assert.equal(await untilThrown(4 * SECOND, { only: ['clawd'] }), false);
  await snowed();
  assert.ok(await untilThrown(20 * SECOND, { only: ['clawd'] }));
  builds(desk.me('chrome'));
  await on(4 * SECOND, () => seen().hits || seen().misses, { only: [] });
  assert.deepEqual([seen().hits, hooks.weather.snowmen().men.length], [0, 1]);
});

const middle = me => ({ x: (me.bbox.l + me.bbox.r) / 2, y: (me.bbox.t + me.bbox.b) / 2 });
const lifts = id => { const me = desk.me(id); if (!me?.bbox) return; desk.mouse.to(middle(me)); if (desk.mouse.down() === id) desk.mouse.to({ x: 600, y: 200 }); desk.mouse.up(); desk.mouse.out(); };
const ENDS = {
  'the thrower picked up': by => lifts(by),
  'the other one picked up': (by, at) => lifts(at),
  'its window moved': () => desk.let([[120, 600, 420, 720], ...WINDOWS.slice(1)]),
  'its window closed': () => desk.let([[], ...WINDOWS.slice(1)]),
  'the other window closed': () => desk.let([WINDOWS[0], [], WINDOWS[2]]),
  'no weather': () => desk.choose({ kind: 'off' }),
  'no snowballs': () => desk.choose({ balls: false }),
  'another size': () => desk.runtime.setOptions({ size: 6 }),
  'the thrower gone': (by, at) => desk.runtime.setOptions({ companions: [at] }),
  'the other one gone': by => desk.runtime.setOptions({ companions: [by] }),
};
const BODIES = ['clawd', 'chrome', 'bit', 'ghost', 'docker', 'tux', 'clippy'], MOMENTS = [100, 450, 800, 1100, 1500, 1800, 2050, 2300, 2600, 3000, 3600, 4300, 5200, 6000, 7000, 8200];
for (let part = 0; part < 2; part++) test(`ended at any moment, with every kind of body, nothing is left of it on anybody (${part + 1} of 2)`, async () => {
  const wrong = [];
  let k = 0;
  for (const [b, by] of BODIES.entries()) for (const [how, end] of Object.entries(ENDS)) {
    const after = MOMENTS[(k * 7 + b) % MOMENTS.length], at = BODIES[(b + 1 + k % 5) % BODIES.length], big = k % 3 === 0;
    if (k++ % 2 !== part) continue;
    await page({ [by]: TWO.clawd, [at]: TWO.chrome }, { how: { ...SOON, back: 1, middle: big ? 1 : 0 } });
    if (!await on(20 * SECOND, () => doing.size, { only: [by] })) { wrong.push(`${by} at ${at}: never begins`); continue; }
    await on(after, () => false, { only: [] });
    end(by, at);
    const left = () => [...people().flatMap(me => leftOn(me).map(what => `${me.design.id}: ${what}`)), ...desk.left().map(o => o.kind), ...(flying().length ? ['in the air'] : [])];
    await on(30 * SECOND, () => !left().length && !doing.size, { only: [] });
    if (left().length || doing.size) wrong.push(`${by} at ${at}, ${how} after ${after}: ${left()}`);
    if (hooks.weather?.throws?.()?.busy) { await on(8 * SECOND, () => !hooks.weather.throws().busy, { only: [] }); if (hooks.weather.throws().busy) wrong.push(`${by} at ${at}, ${how}: it never ends`); }
  }
  assert.deepEqual(wrong, []);
});

test('the page taken away in the middle of it', async () => {
  for (const after of [300, 1200, 2000, 2500, 3500]) {
    await page(TWO, { how: { ...SOON, back: 1 } });
    await on(20 * SECOND, () => doing.size);
    await on(after, () => false, { only: [] });
    const { errors } = desk;
    await desk.close(); desk = null;
    assert.deepEqual(errors, []);
    assert.equal([...props].filter(o => o.kind === 'snowball').length, 0, `after ${after}`);
  }
});

const PARTS = 3;
for (let part = 0; part < PARTS; part++) test(`everybody can, at the one after it, and both are themselves again (${part + 1} of ${PARTS})`, async () => {
  const all = ids.filter(id => designs[id].does?.weather !== false), wrong = [];
  for (const [i, by] of all.entries()) {
    if (i % PARTS !== part) continue;
    const at = all[(i + 1) % all.length];
    await page({ [by]: TWO.clawd, [at]: TWO.chrome }, { how: { ...SOON, middle: i % 2 } });
    if (!await untilThrown(20 * SECOND, { only: [by] })) { wrong.push(`${by} throws none at ${at}`); continue; }
    await on(4 * SECOND, () => seen().hits || seen().misses, { only: [] });
    if (!seen().hits) wrong.push(`${by} misses ${at}`);
    await over().catch(() => {});
    for (const me of [desk.me(by), desk.me(at)]) if (leftOn(me).length) wrong.push(`${by} at ${at}: ${me.design.id} ${leftOn(me)}`);
    if (desk.left().length) wrong.push(`${by} at ${at}: ${desk.left().map(o => o.kind)}`);
  }
  assert.deepEqual(wrong, []);
});
