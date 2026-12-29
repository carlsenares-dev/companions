// A tiny snowman beside a big one (engine/weather/building.js, bigOn; snowman.js): which big one gets one, when and where, who builds it and how, that the big one looks down at it, and that what becomes of the one is nothing to the other.
// In the real runtime with the real snow.   node --test tools/weather-beside.test.mjs
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { snowballDesk } from './lib/snowball-desk.mjs';
import { stackDesk } from './lib/stack-desk.mjs';
import { leftOn } from './lib/left-on.mjs';
import { only } from './lib/snow-sizes.mjs';
import { hooks } from '../engine/hooks.js';
import { SNOW_WEATHER } from '../engine/weather/snow.js';
import { ballsOf, dressOf } from '../engine/weather/manlook.js';
import { FLOOR } from '../engine/world.js';
import { createParents } from '../engine/weather/parents.js';
import { clockNow } from '../engine/clock.js';

const SECOND = 1000, MINUTE = 60 * SECOND, S = 4, TOP = 520, { snowman: own, building, clearing, ball: { throws, gravity } } = SNOW_WEATHER, { stood: [LEAST, MOST], edge: EDGE } = building.beside;
building.late = 0;
const WINDOW = [200, 1400, TOP], OTHER = [20, 180, 200, 400];
let desk = null, start = 5e10;
const closes = async () => { const wrong = desk?.errors ?? []; await desk?.close(); desk = null; only(); assert.deepEqual(wrong.map(String), []); };
afterEach(closes);

const men = () => hooks.weather?.snowmen() ?? { men: [], air: [], claimed: 0 }, idle = who => who.every(id => desk.me(id).idle);
const stand = async (who, at, on = 'w0:top') => { who.forEach((id, i) => desk.world.place(id, on, at[i])); await desk.play(100); };
const plan = (who, asked = false) => hooks.weather.builds(desk.me(who[0]), who[1] ? desk.me(who[1]) : null, asked);
const whole = it => it.site === null && !it.stage && it.balls.length === ballsOf(it.look).length && dressOf(it.look).every(part => it.has.has(part));
const near = (a, b, by = 1e-6) => Math.abs(a - b) <= by;
function begins(who, asked) {
  const script = plan(who, asked);
  assert.ok(script, `${who.join(' and ')} can build one`);
  desk.runtime.commands.run(desk.me(who[0]), async g => { await script(g); });
}
async function builds(who, asked, each = () => {}) {
  const was = men().finished;
  begins(who, asked);
  await desk.until(() => men().men.some(one => one.site));
  const it = men().men.find(one => one.site);
  while (it.site) { each(it); await desk.world.frame(); }
  assert.equal(men().finished, was + 1);
  await desk.until(() => idle(who), 10 * SECOND); await desk.play(300);
  return it;
}
// Two have built a big one between them, where they stood; and it has stood there for so long. (No snowball comes and lies there, if not said.)
async function big({ who = ['clawd', 'bit'], at = [690, 910], windows = [WINDOW, OTHER], waits = MOST, on = 'w0:top', balls = false, asked = 'any', ...more } = {}) {
  await closes();
  only('big');
  desk = await snowballDesk(who, { windows, snow: false, start: start += 1e8, ...more });
  await desk.until(() => idle(who));
  desk.snows({ balls }); await desk.until(() => hooks.weather);
  await stand(who.slice(0, 2), at, on);
  desk.world.pass(building.first + 10 * SECOND); await desk.play(100); await desk.lie();
  const it = await builds(who.slice(0, 2), asked);
  only();
  await later(waits);
  return it;
}
// So much later, with enough snow everywhere (but not more than there was where it stands).
async function later(ms) { desk.world.pass(ms); await desk.play(100); await desk.lie(); }
// And the tiny one beside it, by one of them.
async function pair(more = {}) {
  const parent = await big(more), child = await builds(['bit', 'clawd'].filter(id => plan([id])).slice(0, 1));
  await stand(['clawd', 'bit'], [60, 140], 'w1:top');
  return [parent, child];
}

// ---------- which, when and where ----------
test('a big one gets a tiny one when it has stood there for two to three minutes, by whoever is free, and only one', async () => {
  const waits = [];
  for (let k = 0; k < 4; k++) {
    const it = await big({ seed: `when ${k}`, at: [560 + 60 * k, 780 + 60 * k], waits: LEAST - 5 * SECOND });
    await stand(['clawd', 'bit'], [it.x - 110, it.x + 110]);
    assert.deepEqual([plan(['bit']), plan(['clawd', 'bit'], 'any')], [null, null], 'too early');
    let more = -5;
    for (; !plan(['bit']); more++) { assert.ok(more < (MOST - LEAST) / SECOND + 1, 'never'); desk.world.pass(SECOND); await desk.play(32); }
    waits.push(more);
    assert.ok(plan(['clawd']) && plan(['clawd', 'bit'], true), 'the other one, or both');
    const child = await builds([k % 2 ? 'bit' : 'clawd']);
    assert.deepEqual([child.look.size, whole(child), whole(it), men().men.length], ['tiny', true, true, 2]);
    await later(4 * MINUTE); await stand(['clawd', 'bit'], [it.x - 130, it.x + 130]);
    assert.deepEqual([plan(['clawd'], 'any'), plan(['bit'], 'any'), plan(['clawd', 'bit'], 'any')], [null, null, null], 'a third one');
    // (Nor another one when the first is gone.)
    men().men.splice(men().men.indexOf(child), 1);
    assert.deepEqual([plan(['clawd']), plan(['bit'])].map(script => !!script), [false, false], 'another one');
  }
  assert.ok(Math.min(...waits) >= -1 && Math.max(...waits) - Math.min(...waits) > 5, `${waits} s after the first moment`);
});

test('every second big one gets one; a small one or a tiny one none; and there are three on a page at most', async () => {
  const windows = [[100, 760, 300, 420], [840, 1500, 300, 420], [100, 760, 700, 840], [840, 1500, 700, 840]], who = ['clawd', 'bit'], goes = w => stand(who, [windows[w][0] + 240, windows[w][0] + 440], `w${w}:top`);
  const first = await big({ windows, at: [340, 540], waits: 0 });
  only('big');
  await goes(1); const second = await builds(who, 'any');
  only();
  await later(MOST);
  await goes(1); assert.equal(plan(who, true), null, 'the second one');
  await goes(0); assert.ok(plan(who, true), 'the first one');
  await builds(who, true);
  assert.deepEqual(men().men.map(one => one.look.size), ['big', 'big', 'tiny']);
  await later(MOST);
  for (const w of [0, 1, 2, 3]) { await goes(w); assert.equal(plan(who, 'any'), null, `a fourth one on window ${w}`); }
  assert.deepEqual([first.heap === second.heap, men().men[2].heap === first.heap], [false, true]);
  // (With one gone there is room for the third big one, and that gets one again.)
  hooks.weather.take && men().men.splice(1, 1); second.heap.stands = null;
  only('big'); await goes(2); const third = await builds(who, 'any'); only();
  men().men.splice(1, 1);
  await later(MOST); await goes(2);
  assert.ok(plan(who, true), 'the third one');
  assert.equal(third.look.size, 'big');
  for (const size of ['small', 'tiny']) {
    await closes(); only(size);
    desk = await snowballDesk(who, { windows: [WINDOW, OTHER], snow: false, start: start += 1e8 });
    await desk.until(() => idle(who)); desk.snows(); await desk.until(() => hooks.weather);
    await stand(who, [690, 910]); desk.world.pass(building.first + 10 * SECOND); await desk.play(100); await desk.lie();
    const it = await builds(who, 'any'); only();
    await later(MOST); await stand(who, [it.x - 110, it.x + 110]);
    assert.equal(plan(who, 'any'), null, size);
  }
});

test('only on an edge that is long enough, half of which stays free: not where a window stands before the rest, or it is off the page', async () => {
  const can = async (windows, at = null, more = {}) => { const [x1, x2] = windows[0], mid = at ?? (x1 + x2) / 2, it = await big({ windows, at: [mid - 100, mid + 100], ...more }); await stand(['clawd', 'bit'], [it.x - 100, it.x + 100]); return ['clawd', 'bit'].filter(id => plan([id])).join(); };
  assert.equal(await can([[400, 400 + (EDGE + 2) * S, TOP], OTHER]), 'clawd,bit');
  assert.equal(await can([[400, 400 + (EDGE - 2) * S, TOP], OTHER]), '');
  // (As long, but a part of it isn't on the page.)
  assert.equal(await can([[1600 - (EDGE - 10) * S, 1600 + 20 * S, TOP], OTHER], 1300), '');
  // Another window before a third of it, and before more than half.
  const long = [200, 1400, TOP], before = x2 => [160, x2, TOP - 60, TOP + 60];
  assert.equal(await can([long, OTHER, before(600)], 1000), 'clawd,bit');
  assert.equal(await can([long, OTHER, before(740)], 1000), '');
});

test('not beside one that melts, has lost its head or can\'t be seen, nor where there is no snow for it', async () => {
  for (const [why, does] of Object.entries({
    'it melts': it => { it.on.thaws = Date.now() - building.beside.stood[1]; },
    'its head is gone': it => { it.headless = true; },
    'a window is before it': it => desk.let([WINDOW, OTHER, [it.x - 20, it.x + 20, TOP - 100, TOP - 40]]),
    'too little snow': it => { for (let x = it.x - 320; x < it.x + 320; x += S) desk.take(x, desk.depth(x) - 0.7); },
  })) {
    const it = await big();
    await stand(['clawd', 'bit'], [it.x - 110, it.x + 110]);
    assert.ok(plan(['bit']), 'as it is');
    await does(it); await desk.play(100);
    assert.equal(plan(['bit']), null, why);
  }
});

test('it takes no turn: a snowfall that has had its snowman has this one besides, and one that hasn\'t still has its own', async () => {
  const windows = [[100, 760, 300, 420], [840, 1500, 300, 420], OTHER], who = ['clawd', 'bit'], other = () => stand(['clawd'], [1170], 'w1:top');
  // The big one was the snowfall's own: there is no other one, but the tiny one beside it.
  await big({ windows, at: [340, 540], asked: false });
  await other();
  assert.deepEqual([!!plan(['clawd']), !!plan(['bit'])], [false, true]);
  assert.equal((await builds(['bit'])).look.size, 'tiny');
  // It was asked for, and has its tiny one: the snowfall's own is still to come.
  await big({ windows, at: [340, 540] });
  assert.equal((await builds(['bit'])).look.size, 'tiny');
  await other();
  assert.ok(plan(['clawd']));
});

test('two do it when it is time for two again, else one of them alone', async () => {
  const it = await big({ waits: LEAST });
  await later(MOST - LEAST - 5 * SECOND);
  await stand(['clawd', 'bit'], [it.x - 110, it.x + 110]);
  desk.runtime.setOptions({ gatherings: 'rarely' }); await desk.play(100); desk.world.pass(5 * SECOND); await desk.play(50);
  const alone = await builds(['clawd', 'bit']);
  assert.deepEqual([alone.who.length, alone.look.size], [1, 'tiny']);
  const next = await big();
  desk.world.pass(building.again); await desk.play(50); await desk.lie();
  await stand(['clawd', 'bit'], [next.x - 110, next.x + 110]);
  assert.equal((await builds(['clawd', 'bit'])).who.length, 2);
});

test('two that stand where no snow lies go up for it, also when the snowfall has had its own', async () => {
  const it = await big({ asked: false });
  desk.world.pass(building.again); await desk.play(50); await desk.lie();
  for (let x = S / 2; x < 1600; x += S) hooks.weather.take(FLOOR, x, 99);
  await stand(['clawd', 'bit'], [500, 900], 'floor');
  await desk.until(() => idle(['clawd', 'bit']), 30 * SECOND);
  // (The other one is asked last, after what one can do alone.)
  const things = hooks.weather.things(desk.me('clawd'));
  assert.equal(things.length, 2, 'there is something for two');
  desk.runtime.commands.run(desk.me('clawd'), async g => { await things.at(-1)[2](g); });
  await desk.until(() => men().finished === 2, 60 * SECOND);
  const child = men().men.at(-1);
  assert.deepEqual([child.look.size, child.heap === it.heap, child.who.length], ['tiny', true, 2]);
});

// ---------- how ----------
for (const [who, by] of [[['clawd', 'bit'], ['bit']], [['clawd', 'bit'], ['clawd', 'bit']], [['zeus', 'tux'], ['tux', 'zeus']], [['ghost', 'snail'], ['snail']], [['chrome', 'jellyfish'], ['jellyfish', 'chrome']]]) test(`${by.join(' and ')} beside the big one: close, not in it, looking the same way, with snow that lay beside it; and nobody stands before the two`, async () => {
  const it = await big({ who });
  await desk.until(() => idle(who)); desk.world.pass(building.again); await desk.play(50); await desk.lie();
  await stand(who, [it.x - 110, it.x + 110]);
  const { from, to } = it.on, foot = () => it.heap.h.slice(from - it.heap.first, to - it.heap.first + 1).map((h, c) => h + it.heap.trod[from - it.heap.first + c]), dressed = [...it.has];
  let had = foot(), looked = null, most = 0;
  const child = await builds(by, false, one => {
    const now = foot();
    assert.ok(now.every((h, c) => h >= had[c] - 1e-9), 'snow is taken from under the big one');
    had = now;
    if (it.gaze[0] === Math.sign(one.x - it.x) && it.gaze[1] === 1 && one.has.size > 2) looked ??= desk.world.now;
    most = Math.max(most, one.y - it.y);
  });
  const gap = Math.abs(child.x - it.x) - it.balls[0].across / 2 * it.s - child.balls[0].across / 2 * child.s;
  assert.ok(gap >= child.s - 0.01 && gap <= 3 * child.s, `${gap / child.s} of its pixels between them`);
  assert.deepEqual([child.look.size, child.look.face, child.heap === it.heap, child.s <= it.s], ['tiny', it.look.face, true, true]);
  assert.ok(looked, 'the big one doesn\'t look down at it');
  assert.deepEqual([[...it.has], whole(it), whole(child)], [dressed, true, true]);
  // One alone stands on the outer side, two on both sides of the family.
  const side = Math.sign(child.x - it.x), xs = by.map(id => desk.me(id).x);
  if (by.length < 2) assert.ok((xs[0] - child.x) * side > 0); else assert.ok(Math.min(...xs) < Math.min(it.x, child.x) && Math.max(...xs) > Math.max(it.x, child.x));
  for (const id of by) { const me = desk.me(id); assert.deepEqual([leftOn(me), me.pose.armL, me.pose.armR, me.pose.eyes], [[], 'side', 'side', 'center'], id); const { l, r } = me.bbox; for (const one of [it, child]) assert.ok(l > one.x || r < one.x, `${id} stands before the ${one.look.size} one`); }
});

test('somebody larger than those who built the big one builds it no larger, by its pixels', async () => {
  const it = await big();
  desk.runtime.setCompanion('bit', { size: 2 }); await desk.play(100);
  await stand(['bit'], [it.x + 140]);
  assert.ok(desk.me('bit').s > it.s);
  const child = await builds(['bit']);
  assert.deepEqual([child.s, child.look.size, whole(it)], [it.s, 'tiny', true]);
});

test('the big one looks at it for a moment only, and asks for no frame after', async () => {
  const [it, child] = await pair();
  await desk.play(own.looks);
  assert.equal(it.glances, null);
  // Its head knocked off in that moment, or the tiny one gone: it looks nowhere any more.
  for (const [does, back] of [[() => { it.headless = true; }, () => { it.headless = false; }], [() => { men().men.splice(1, 1); }, () => { men().men.push(child); }]]) {
    it.glances = { to: child, since: Infinity };
    await desk.play(SECOND);
    assert.deepEqual([!!it.glances, it.gaze], [true, [Math.sign(child.x - it.x), 1]]);
    does(); await desk.play(100);
    assert.equal(it.glances, null);
    back();
  }
  desk.choose({ kind: 'snow', often: 'rarely', started: Date.now() - 60 * MINUTE, bottom: true });
  await desk.until(() => !hooks.weather.falling() && !men().men.some(one => one.watches || one.glances), MINUTE); await desk.play(3 * SECOND);
  assert.deepEqual([desk.weather.level(), it.gaze, child.gaze, men().men.length], ['still', [0, 0], [0, 0], 2]);
});

test('one of the person\'s own on that edge keeps its room: the tiny one goes to the other side, or there is none', async () => {
  for (const [far, sides] of [[[45], 1], [[45, -45], 0], [[90, -90], 2]]) {
    await closes(); only('big');
    desk = await stackDesk({ who: ['clawd', 'bit'], start: start += 1e8, windows: [WINDOW, OTHER] });
    await desk.until(() => idle(['clawd', 'bit']));
    await stand(['clawd', 'bit'], [690, 910]);
    desk.mouse.to({ x: 5, y: 5 }); desk.world.pass(building.first + 10 * SECOND); await desk.play(100); await desk.lie();
    const it = await builds(['clawd', 'bit'], 'any');
    only();
    desk.runtime.setCompanion('clawd', { does: { weather: false } });
    await stand(['clawd', 'bit'], [60, 140], 'w1:top');
    for (const d of far) await desk.stack(it.x + d * S, [6]);
    desk.mouse.to({ x: 5, y: 5 });
    await later(MOST);
    let free = 0;
    for (const side of [-1, 1]) { await stand(['bit'], [it.x + side * 110]); if (plan(['bit'])) free++; }
    assert.equal(free, sides, `with ${far.length} of the person\'s, ${far} units away`);
  }
});

// ---------- each for itself ----------
async function inHand() {
  const { every } = desk;
  desk.every = 100;
  if (desk.ball()?.state !== 'lying') await desk.aBall();
  desk.every = every;
  await desk.grab();
}
async function throwsAt(x, y, r, { dir = 1, far = 360, falls = 90 } = {}) {
  const high = y - falls, went = dir * far / Math.sqrt(2 * falls / (gravity * S)) * throws.over / 1000, from = x - dir * far - went;
  await desk.mouse.moves([{ x: desk.mouse.at.x, y: 160, ms: 160 }, { x: from, y: 160, ms: 400 }, { x: from, y: high, ms: 240 }]);
  await desk.play(160);
  desk.ball().r = r;
  await desk.mouse.moves([{ x: from + went, y: high, ms: throws.over }]);
  desk.mouse.up();
}
const flying = () => ['flying', 'rolling'].includes(desk.ball()?.state);

test('small ones that hit the same place over and over leave each square of it once: there is never more of it than the snowman is large', async () => {
  const [it] = await pair({ balls: true }), side = Math.sign(it.x - 800) || 1, seen = [];
  for (let k = 0; k < 6; k++) {
    await inHand();
    await throwsAt(it.x, it.y - 24 * it.s, 4, { dir: side });
    await desk.until(() => !flying(), 10 * SECOND); await desk.play(100);
    seen.push(it.snowed.length);
  }
  assert.ok(whole(it) && seen[0] > 0, `${seen}`);
  assert.equal(new Set(it.snowed.map(String)).size, it.snowed.length, `${seen}`);
});

test('a ball that hits the one leaves the other as it is, and a large one takes both along', async () => {
  // Small and middle ones, at the head of the big one and at the tiny one from its side.
  for (const [r, at] of [[4, 'big'], [8, 'big'], [4, 'tiny'], [8, 'tiny']]) {
    const [it, child] = await pair({ balls: true }), side = Math.sign(child.x - it.x);
    await inHand();
    await throwsAt(...(at === 'big' ? [it.x, it.y - 24 * it.s] : [child.x, child.y - 4 * child.s]), r, { dir: -side });
    await desk.until(() => !flying(), 10 * SECOND); await desk.play(100);
    const [hit, other] = at === 'big' ? [it, child] : [child, it];
    assert.ok(whole(other) && !other.snowed.length && men().men.includes(other), `${r} at the ${at} one: the other one`);
    if (r < 6) assert.ok(hit.snowed.length > 0 && whole(hit), `${r} at the ${at} one`); else assert.ok(hit.headless || !men().men.includes(hit), `${r} at the ${at} one`);
  }
  for (const from of [1, -1]) {
    const [it, child] = await pair({ balls: true });
    await inHand();
    await throwsAt(it.x, it.y - 9 * it.s, 14, { dir: from });
    await desk.until(() => !men().men.length, 6 * SECOND);
    assert.ok(flying(), 'it goes on');
    assert.deepEqual([men().men.includes(it), men().men.includes(child)], [false, false]);
    await desk.until(() => !men().air.length, 15 * SECOND);
  }
});

test('they go along with their window, come down with it when it is closed, and melt each by itself', async () => {
  const [it, child] = await pair(), apart = child.x - it.x;
  desk.let([[260, 1460, TOP - 40], OTHER]); await desk.play(100);
  assert.ok(near(child.x - it.x, apart) && it.wobble && child.wobble && near(it.heap.y, TOP - 40));
  await desk.play(own.wobbles + 100);
  desk.let([[], OTHER]);
  await desk.until(() => !men().men.length, 3 * SECOND);
  assert.equal(men().air.filter(one => !one.hat).length, 5, 'three balls and two');
  await desk.until(() => !men().air.length, 15 * SECOND);
  // The snow under the one is gone, and it melts; the other stands as it did.
  for (const k of [0, 1]) {
    const all = await pair(), [melts, stays] = k ? [all[1], all[0]] : all;
    melts.on.thaws = Date.now() - own.melts * 0.5; await desk.play(6 * SECOND);
    assert.ok(melts.stage > 1 && !stays.stage && whole(stays), `${melts.stage}, ${stays.stage}`);
  }
  // Switched off both go with the snow, another size of everybody and they are gone at once.
  await pair();
  desk.choose({ kind: 'off' }); await desk.play(clearing.heaps + 2 * SECOND);
  assert.deepEqual([men().men.length, men().air.length], [0, 0]);
  await pair();
  desk.runtime.setOptions({ size: 6 }); await desk.world.frame(); await desk.world.frame();
  assert.deepEqual([men().men.length, men().air.length], [0, 0]);
});

// ---------- cut short ----------
const middle = id => { const { l, r, t, b } = desk.me(id).bbox; return { x: (l + r) / 2, y: (t + b) / 2 }; };
const CUTS = {
  async 'picked up'(id) { desk.mouse.press(middle(id)); await desk.play(20); desk.mouse.to({ x: desk.mouse.at.x + 20, y: desk.mouse.at.y - 60 }); await desk.play(200); },
  async clicked(id) { desk.mouse.press(middle(id)); await desk.play(20); desk.mouse.up(); await desk.play(40); },
  async 'the window moved'() { desk.let([[230, 1430, TOP - 40], OTHER]); await desk.play(40); },
  async 'the snow off'() { desk.choose({ kind: 'off' }); await desk.play(40); },
  async 'the snowballs off'() { desk.choose({ balls: false }); await desk.play(40); },
  async 'the window closed'() { desk.let([[], OTHER]); await desk.play(2 * SECOND); },
  async 'another size'() { desk.runtime.setOptions({ size: 6 }); await desk.play(40); },
};
for (const by of [['bit'], ['clawd', 'bit'], ['ghost'], ['zeus', 'fox']]) test(`cut short at any frame it leaves nothing on ${by.join(' and ')}, and the big one stands as before`, async () => {
  const who = by.length > 1 ? by : [by[0], 'cat'], page = { who }, goes = async it => { desk.world.pass(building.again); await desk.play(50); await desk.lie(); await stand(who, [it.x - 110, it.x + 110]); }, N = 21;
  let it = await big(page);
  await goes(it);
  const from = desk.world.now;
  await builds(by);
  const takes = desk.world.now - from;
  for (let k = 0; k < N; k++) {
    const after = takes * (k + 0.37) / N, [cut, does] = Object.entries(CUTS)[k % 7], why = `${Math.round(after)} ms, ${cut}`;
    it = await big(page);
    await goes(it);
    begins(by);
    await desk.world.play(after, 1000 / 60);
    const child = men().men.find(one => one !== it), up = child?.n === 2;
    await does(by.at(-1));
    if (['the window closed', 'another size'].includes(cut)) assert.equal(men().men.length, 0, why);
    else {
      assert.ok(men().men.includes(it) && !it.headless && it.has.has('hat') && !it.snowed.length, `${why}: the big one`);
      if (child && cut !== 'the snowballs off') assert.deepEqual([child.site, men().men.includes(child)], [null, up], `${why}: the tiny one`);
    }
    desk.mouse.up();
    await desk.until(() => idle(by) && by.every(id => !desk.me(id).moving), 90 * SECOND); await desk.play(300);
    for (const id of by) {
      const me = desk.me(id), { pose: { armL, armR, eyes } } = me;
      assert.deepEqual([leftOn(me), armL, armR, eyes, me.view], [[], 'side', 'side', 'center', 'front'], `${why}: ${id}`);
      await desk.until(() => me.shape.bw === me.shapes.normal.bw && me.shape.bh === me.shapes.normal.bh, 2 * SECOND);
    }
    await desk.until(() => !men().air.length, 10 * SECOND); await desk.play(own.looks + 500);
    assert.ok(men().men.every(one => !one.site && !one.glances && !one.watches && !one.landed && !one.shift), `${why}: something still moves`);
  }
});

test('nothing is left when all of it is taken away in the middle', async () => {
  const it = await big();
  await stand(['clawd', 'bit'], [it.x - 110, it.x + 110]);
  begins(['bit']);
  await desk.play(6 * SECOND);
  assert.equal(men().men.length, 2);
  const runtime = desk.runtime;
  await desk.close(); desk = null;
  assert.equal(hooks.weather, undefined);
  assert.ok(runtime);
});

test('how long a big one stands there before it gets a tiny one is asked for each time: the gallery makes it none at all for its pictures', () => {
  const kind = { ...SNOW_WEATHER, building: { ...SNOW_WEATHER.building, beside: { ...SNOW_WEATHER.building.beside } } }, parents = createParents({ kind, men: {} });
  const man = { shown: true, stage: 0, awaits: true, headless: false, at: 40, born: clockNow() };
  assert.equal(parents.isDue(man), false);
  kind.building.beside.stood = [0, 0];
  assert.equal(parents.isDue(man), true);
});
