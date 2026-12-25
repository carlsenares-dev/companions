// One throw at a time on a page, whoever throws at whom: at each other (engine/weather/throws.js), at the pointer (teasing.js), in a fight (fight.js) or in one that somebody chose (goingup.js, plays). And who isn't
// thrown at for what it does in the snow just then. In the real runtime with the real snow.   node --test tools/weather-one-throw.test.mjs
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { snowballDesk } from './lib/snowball-desk.mjs';
import { leftOn } from './lib/left-on.mjs';
import { only } from './lib/snow-sizes.mjs';
import { pace } from '../engine/activity.js';
import { isCurrent } from '../engine/core.js';
import { fighters, fightsBegun } from '../engine/abilities/snowballfight.js';
import { hooks } from '../engine/hooks.js';
import { props } from '../engine/stage.js';
import { thingsInSnow } from '../engine/weather/moves.js';
import { SNOW_WEATHER } from '../engine/weather/snow.js';

const SECOND = 1000, MINUTE = 60 * SECOND, { throws, teases, playing, building } = SNOW_WEATHER, HAD = { throws: { ...throws }, teases: { ...teases }, playing: { ...playing } };
const WINDOWS = [[80, 760, 460, 760], [900, 1540, 320, 640]], PLAYED = { played: true, reason: null };
// Everything as often as it can be: whoever may throw does so at once.
const SOON = { throws: { again: [300, 300], turns: 0, free: 500, more: [0, 0], looksFor: 100, same: 0 }, teases: { again: 1000, looksFor: 100, most: 99, free: 500 }, playing: { rematch: [2000, 2000], again: [500, 500], first: 0, fights: 99 } };
building.late = 0;
let desk = null, doing = new Map(), start = 2e11;
afterEach(async () => {
  const wrong = desk?.errors ?? [];
  await desk?.close(); desk = null; pace.gatherings = 'normal'; only();
  Object.assign(throws, HAD.throws); Object.assign(teases, HAD.teases); Object.assign(playing, HAD.playing);
  assert.deepEqual(wrong.map(String), []);
});
// They stand there, each { id: [on, x] }, in enough snow, and do nothing by themselves but what they are asked here. `how`: what comes how soon.
async function page(who, { how = SOON, snowed = 3 * MINUTE, ...more } = {}) {
  await desk?.close(); desk = null; doing = new Map();
  for (const [kind, all] of Object.entries(HAD)) Object.assign(SNOW_WEATHER[kind], all, how[kind]);
  desk = await snowballDesk(Object.keys(who), { every: 32, windows: WINDOWS, snow: false, start: start += 1e8, ...more, host: { idle: () => Infinity, ...more.host } });
  await desk.until(() => people().every(me => me.idle));
  desk.choose({ kind: 'snow', often: 'rarely', started: Date.now() - snowed, bottom: true });
  for (const [id, [on, x]] of Object.entries(who)) desk.world.place(id, on, x);
  desk.mouse.out(); await desk.until(() => hooks.weather?.depthAt); await desk.play(200); await desk.lie();
}
const people = () => desk.runtime.inspect.cast, weather = () => hooks.weather, men = () => weather().snowmen(), seen = () => weather().throws();
// What anybody who rests is asked in every frame; and now and then two that stand there have a fight (`fights`).
function asks({ only: those = null, fights = false } = {}) {
  for (const me of people()) {
    const its = doing.get(me), { id } = me.design;
    if ((those && !those.includes(id)) || me.moving || !me.anchor || !me.idle || (its && isCurrent(its))) continue;
    const script = weather().notice(me) ?? (fights ? thingsInSnow(me, 1, weather().mayFight()).find(([, , , big]) => big === 2)?.[2] : null);
    if (script) desk.runtime.commands.run(me, async g => { doing.set(me, g); try { await script(g); } finally { if (doing.get(me) === g) doing.delete(me); } });
    if (script) break;                                     // (one in a frame has an idea: whoever wants a fight and finds that somebody was quicker throws one up for itself)
  }
}
async function on(ms, there = () => false, { each = () => {}, ...who } = {}) {
  for (const end = desk.world.now + ms; desk.world.now < end;) { asks(who); await desk.play(desk.every); each(); if (there()) return true; }
  return false;
}
const over = (ms = 40 * SECOND) => desk.until(() => !doing.size && !balls().length && people().every(me => me.idle), ms);
// The balls that anybody has made for somebody, in a hand, on the ground beside it or in the air. (Not the page's one for the person.)
const balls = () => [...props].filter(o => o.kind === 'snowball');
const shows = (id, options) => { const it = { answer: null }; desk.runtime.showMe.play(id, 'weather', options).then(answer => { it.answer = answer; }); return it; };

// ---------- one at a time ----------
test('with everybody eager to throw nobody ever has a ball while somebody else has one, but the two in a fight; and all of it happens: at each other, at the pointer, in fights', async () => {
  const who = { clawd: ['w0:top', 200], chrome: ['w0:top', 420], bit: ['w0:top', 640], tux: ['w1:top', 1000], cat: ['w1:top', 1200], ghost: ['w1:top', 1420] };
  await page(who, { host: { idle: () => 0 } });
  const all = new Set(), wrong = [];
  let teased = 0, before = fightsBegun();
  desk.mouse.to({ x: 830, y: 260 });
  const each = () => {
    // (Whoever makes one for the person throws it at nobody.)
    const owners = [...new Set(balls().map(ball => ball.owner))].filter(me => !weather().apart(me)), two = fighters();
    if (owners.length > 1 && !owners.every(me => two?.includes(me))) wrong.push(owners.map(me => me.design.id).join());
    if (owners.length === 1 && !two && seen().busy === false) teased++;
    for (const me of owners) all.add(me.design.id);
  };
  for (let k = 0; k < 8; k++) {
    // (The pointer has come to rest just now.)
    desk.mouse.to({ x: 830 + (k % 2 ? 3 : -3), y: 262 });
    await on(20 * SECOND, undefined, { each, fights: true });
    await desk.lie();
    for (const [id, [on, x]] of Object.entries(who)) if (desk.me(id).idle && !desk.me(id).moving) desk.world.place(id, on, x);
  }
  assert.deepEqual([...new Set(wrong)], []);
  assert.ok(seen().throws > 3 && fightsBegun() - before > 1 && teased > 10 && all.size > 3, JSON.stringify([seen(), fightsBegun() - before, teased, [...all]]));
});

test('a fight that somebody chose is the next: it waits for the ball that is in the air, and meanwhile nobody begins another one, nor throws one back', async () => {
  for (const moment of ['made', 'in the air', 'hit']) {
    await page({ clawd: ['w0:top', 660], chrome: ['w1:top', 960], bit: ['w0:top', 200], tux: ['w0:top', 360] }, { how: { ...SOON, throws: { ...SOON.throws, back: 1, middle: 0 } } });
    const at = { made: () => balls().some(ball => ball.held), 'in the air': () => seen().air.length > 0, hit: () => seen().hits > 0 }[moment];
    assert.ok(await on(20 * SECOND, at, { only: ['clawd', 'chrome'] }), moment);
    const { throws: was } = seen(), begun = fightsBegun(), show = shows('bit', { with: 'tux', what: 'fight' });
    const wrong = [];
    await on(40 * SECOND, () => show.answer, { only: ['clawd', 'chrome'], each: () => {
      const two = fighters();
      if (two && balls().some(ball => !two.includes(ball.owner))) wrong.push('somebody else has a ball');
      if (two && two.some(me => !['bit', 'tux'].includes(me.design.id))) wrong.push('others fight');
    } });
    assert.deepEqual([show.answer, fightsBegun() - begun, seen().throws - was, wrong], [PLAYED, 1, moment === 'made' ? 1 : 0, []], moment);
    await over();
    for (const me of people()) assert.deepEqual(leftOn(me), [], `${moment}: ${me.design.id}`);
  }
});

test('a fight that somebody chose waits for one that goes on already, and the two watch it', async () => {
  await page({ clawd: ['w1:top', 1000], chrome: ['w1:top', 1200], bit: ['w0:top', 200], tux: ['w0:top', 360] });
  assert.ok(weather().fights(desk.me('clawd'), desk.me('chrome')));
  await desk.play(2 * SECOND);
  const begun = fightsBegun(), show = shows('bit', { with: 'tux', what: 'fight' }), eyes = new Set(), first = fighters();
  assert.deepEqual(first.map(me => me.design.id), ['clawd', 'chrome']);
  while (fighters()?.[0] === first[0]) { assert.equal(show.answer, null); assert.equal(fightsBegun(), begun); eyes.add(desk.me('bit').pose.eyes); await desk.play(32); }
  assert.ok(eyes.has('right') || eyes.has('up'), [...eyes].join());
  await desk.until(() => show.answer, 40 * SECOND);
  assert.deepEqual([show.answer, fightsBegun() - begun], [PLAYED, 1]);
});

// ---------- whom nobody throws at ----------
test('nobody throws at whoever builds a snowman, stands before one that is being built, makes a ball for the person or is part of what somebody chose; and does afterwards', async () => {
  // Two build one, and a third one stands in the middle of that.
  await page({ clawd: ['w1:top', 960], bit: ['w0:top', 300], tux: ['w0:top', 520], duck: ['floor', 60] });
  only('small');
  const script = weather().builds(desk.me('bit'), desk.me('tux'), 'any');
  let done = false;
  desk.runtime.commands.run(desk.me('bit'), async g => { await script(g); });
  await desk.until(() => men().men.some(man => man.site));
  const [man] = men().men;
  desk.world.place('duck', 'w0:top', man.x);
  let frames = 0;
  await on(40 * SECOND, () => { done = !man.site; if (!done) { frames++; assert.deepEqual([seen().throws, ['bit', 'tux', 'duck'].map(id => weather().apart(desk.me(id)))], [0, [true, true, true]]); } return done; }, { only: ['clawd'] });
  assert.ok(done && frames > 100, `${frames}`);
  assert.equal(weather().apart(desk.me('duck')), false);
  assert.ok(await on(30 * SECOND, () => seen().throws > 0, { only: ['clawd'] }), 'and then');
  // What somebody chose: from when they set out for it.
  for (const options of [{ with: 'tux', what: 'fight' }, { with: 'tux', what: 'snowman' }, { what: 'snowman' }]) {
    const alone = !options.with, all = { clawd: ['w1:top', 960], bit: ['w0:top', 300], ...(alone ? {} : { tux: ['w0:top', 480] }) };
    await page(all);
    const show = shows('bit', options);
    await on(60 * SECOND, () => { if (!show.answer) assert.equal(seen().throws, 0, JSON.stringify(options)); return show.answer; }, { only: ['clawd'] });
    assert.deepEqual(show.answer, PLAYED);
    await desk.until(() => people().every(me => me.idle)); desk.world.place('bit', 'w0:top', 660); await desk.lie();
    assert.ok(await on(30 * SECOND, () => seen().throws > 0, { only: ['clawd'] }), JSON.stringify(options));
  }
});

test('a fight of two is none of those who stand before a snowman that is being built', async () => {
  await page({ bit: ['w0:top', 300], tux: ['w0:top', 520], duck: ['floor', 60], chrome: ['floor', 1500] });
  only('small');
  const script = weather().builds(desk.me('bit'), desk.me('tux'), 'any');
  desk.runtime.commands.run(desk.me('bit'), async g => { await script(g); });
  await desk.until(() => men().men.some(man => man.site));
  const [man] = men().men, begun = fightsBegun(), stand = () => { desk.world.place('duck', 'w0:top', man.x - 40); desk.world.place('chrome', 'w0:top', man.x + 50); };
  stand();
  await on(40 * SECOND, () => { if (man.site) assert.equal(fightsBegun(), begun); return !man.site; }, { only: ['duck', 'chrome'], fights: true });
  stand();
  assert.ok(await on(20 * SECOND, () => fightsBegun() > begun, { only: ['duck', 'chrome'], fights: true }));
});
