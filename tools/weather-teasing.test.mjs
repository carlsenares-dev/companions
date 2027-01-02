// A snowball for the pointer (engine/weather/teasing.js): when somebody throws one, that it is plainly meant for it, where it bursts, what its thrower does then, and that it is never in the person's way. In the
// real runtime with the real snow.   node --test tools/weather-teasing.test.mjs
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { designs, ids } from './lib/live.mjs';
import { leftOn } from './lib/left-on.mjs';
import { snowballDesk } from './lib/snowball-desk.mjs';
import { pace } from '../engine/activity.js';
import { env, isCurrent } from '../engine/core.js';
import { eyesOn } from '../engine/pointer-moves.js';
import { hooks } from '../engine/hooks.js';
import { props } from '../engine/stage.js';
import * as fx from '../engine/particles.js';
import { SNOW_WEATHER } from '../engine/weather/snow.js';

const S = 4, SECOND = 1000, MINUTE = 60 * SECOND, { teases } = SNOW_WEATHER, WINDOWS = [[200, 760, 420, 700], [820, 1400, 420, 700]];
let desk = null;
afterEach(async () => { const wrong = desk?.errors ?? []; await desk?.close(); desk = null; pace.gatherings = 'normal'; assert.deepEqual(wrong.map(String), []); });
// One stands in the snow at `x` and does nothing by itself but what it is asked here in every frame as one that rests is (`plays`), so that every ball in the air is one of
// these. And the pointer has just come to rest at `at`: more than the 60 units away within which it would get a ball of its own from there, and there is no first one of the snowfall (nobody is at the
// computer, as far as that knows).
const page = async (id = 'clawd', { x = 300, on = 'w0:top', at = { x: 660, y: 600 }, ...more } = {}) => {
  await desk?.close(); desk = null;
  desk = await snowballDesk([id], { every: 32, windows: WINDOWS, host: { idle: () => Infinity }, ...more });
  desk.world.place(id, on, x); who = id;
  desk.mouse.to({ x: at.x + 300, y: at.y }); await desk.play(100);
  await desk.mouse.moves([{ ...at, ms: 900 }]);
  return desk;
};
// One in the air. (Without hands one pushes it together beside its feet first.)
const flying = () => [...props].find(o => o.kind === 'snowball' && !o.held && Math.hypot(o.x - o.owner.x, o.y - o.owner.y) > 16 * S);
let who = null, doing = null;                              // what it does now, until that is over or ends otherwise
const asks = () => {
  const me = desk.me(who);
  if (!me || me.moving || !me.anchor || (doing?.desk === desk && isCurrent(doing.g))) return;
  const script = hooks.weather?.notice?.(me);
  if (script) desk.runtime.commands.run(me, async g => { doing = { desk, g }; try { await script(g); } finally { if (doing?.g === g) doing = null; } });
};
// Plays on until one flies (true), or for so long at most.
async function untilThrown(ms, each = () => {}) {
  for (const end = desk.world.now + ms; desk.world.now < end;) { asks(); await desk.play(desk.every); each(); if (flying()) return true; }
  return false;
}

// Nearer than this to the tip nothing of a ball's middle comes: half of it, and `beside` units.
const clear = me => 2.5 * me.s + teases.beside * S;
// Where the specks in the air are: their left, top, width and height, as they are drawn.
function specks() {
  const had = env.ctx, seen = [];
  env.ctx = { set fillStyle(_) {}, globalAlpha: 1, fillRect: (...box) => seen.push(box) };
  try { fx.draw(desk.world.now); } finally { env.ctx = had; }
  return seen;
}
// Where it would look if it looked at that.
const looksAt = (me, p) => { const it = { ...me, pose: {} }; eyesOn(it, p); return it.pose.eyes; };
// Plays on, a frame of 16 ms at a time, as long as that is so (or as long as it is about it). `each()` in every frame.
async function goesOn(there = () => doing, each = () => {}) { for (let k = 0; there() && k < 1000; k++) { await desk.play(16); each(); } }
// What is drawn of it: calls each() in every frame as that is drawn, until the function this gives is called. (Between two frames it can be otherwise.)
function asDrawn(each) { const probe = { kind: 'probe', redraw: 'still', drawFront: each }; props.add(probe); return () => props.delete(probe); }
// Until somebody begins with one.
const begins = () => desk.until(() => { asks(); return doing; }, 40 * SECOND);

test('one in the snow throws a ball that bursts half a ball and a unit and a half beside the tip of a resting pointer, on its own side, and nothing is left', async () => {
  for (const [id, x, at] of [['clawd', 300, { x: 700, y: 560 }], ['bit', 700, { x: 300, y: 600 }], ['snail', 300, { x: 680, y: 480 }], ['cat', 470, { x: 474, y: 745 }]]) {
    await page(id, { x, at });
    const me = desk.me(id), before = desk.snow(200, 760), side = Math.abs(me.x - at.x) > clear(me) ? Math.sign(me.x - at.x) : 0;
    desk.every = 16;
    assert.ok(await untilThrown(40 * SECOND), `${id} threw none`);
    let last = null, least = Infinity;
    await goesOn(flying, () => { const it = flying(); if (it) { last = { x: it.x, y: it.y }; least = Math.min(least, Math.hypot(it.x - at.x, it.y - at.y)); } });
    assert.ok(least >= clear(me) - 1, `${id}: ${least} from the tip`);
    if (side) assert.ok(Math.hypot(last.x - (at.x + side * clear(me)), last.y - at.y) < 3 * S, `${id}: ends at ${last.x}, ${last.y}`);
    else assert.ok(Math.hypot(last.x - at.x, last.y - at.y) < clear(me) + 3 * S, `${id}: ends at ${last.x}, ${last.y}`);
    // The specks stay on its side of the tip, and go down.
    const first = specks(), mean = list => list.reduce((sum, [, y]) => sum + y, 0) / list.length;
    assert.ok(first.length >= 8 && first.length <= 20, `${id}: ${first.length} specks`);
    let low = -Infinity;
    for (const from = desk.world.now; desk.world.now - from < teases.bursts;) {
      for (const [l, , w] of specks()) if (side) assert.ok(side > 0 ? l >= at.x : l + w <= at.x, `${id}: a speck over the tip, ${l - at.x}`);
      if (specks().length) low = Math.max(low, mean(specks()));
      await desk.play(16);
    }
    if (side) assert.ok(low > mean(first) + 2 * S, `${id}: they slide down`);
    await desk.play(32);
    assert.equal(specks().length, 0, `${id}: and they are gone`);
    assert.ok(desk.snow(200, 760) >= before - 6, 'no snow anywhere else');
  }
});

test('it has its eyes on the pointer from the first moment to the end, winds up away from it, and laughs at it', async () => {
  for (const [id, x, at] of [['clawd', 300, { x: 700, y: 560 }], ['bit', 700, { x: 300, y: 600 }], ['tux', 300, { x: 440, y: 100 }]]) {
    await page(id, { x, at });
    const me = desk.me(id), dir = Math.sign(at.x - x), wrong = new Set();
    let back = 0, over = 0, hops = 0, up = false, glint = false, thrown = false;
    await begins();
    const seen = asDrawn(() => { if (doing && me.pose.eyes !== looksAt(me, at)) wrong.add(me.pose.eyes); });
    await goesOn(() => doing, () => {
      if (!doing) return;
      thrown ||= !!flying(); glint ||= [...props].some(o => o.kind === 'glint');
      if (!thrown) { back = Math.max(back, -dir * me.rot); over = Math.max(over, dir * me.rot); }
      if (thrown && !flying()) { const high = me.jump > 1.2 * me.s; if (high && !up) hops++; up = high; }
    });
    seen();
    assert.deepEqual([thrown, glint, [...wrong]], [true, true, []], id);
    assert.ok(back > 0.9 * teases.leans, `${id} leans back by ${back}`);
    assert.ok(over > 0.9 * teases.nods, `${id} leans over to it by ${over}`);
    assert.ok(hops >= 3, `${id} laughs: ${hops} hops`);
    await desk.play(200);
    assert.deepEqual(leftOn(me), [], id);
  }
});

test('a pointer that moves on before the ball is thrown is what it is aimed at, wherever that is by then', async () => {
  await page();
  await begins();
  await desk.play(300);
  // (A quick one, too, which isn't work.) Its eyes go along with it, whatever it does meanwhile.
  const over = { x: 330, y: 120 }, to = { x: 700, y: 540 }, me = desk.me('clawd'), seen = new Set();
  await desk.mouse.moves([{ ...over, ms: 250 }]); await desk.play(64);
  const stops = asDrawn(() => seen.add(me.pose.eyes));
  await desk.play(200);
  assert.deepEqual([...seen], ['up']);
  seen.clear();
  await desk.mouse.moves([{ ...to, ms: 300 }]); await desk.play(64);
  seen.clear(); await desk.play(64); stops();
  assert.deepEqual([...seen], ['right']);
  assert.ok(await untilThrown(5 * SECOND));
  let last = null;
  await goesOn(flying, () => { const it = flying(); if (it) last = { x: it.x, y: it.y }; });
  assert.ok(Math.hypot(last.x - (to.x - clear(me)), last.y - to.y) < 3 * S, `ends at ${last.x}, ${last.y}`);
});

test('one that has moved on while the ball was in the air was missed: that bursts where the pointer was, and its thrower looks after it and lets its head sink', async () => {
  for (const id of ['clawd', 'snail']) {
    await page(id);
    const me = desk.me(id), at = { ...desk.mouse.at };
    desk.every = 16;
    assert.ok(await untilThrown(40 * SECOND));
    let last = null;
    await desk.mouse.moves([{ x: 720, y: 440, ms: 120 }]);
    await goesOn(flying, () => { const it = flying(); if (it) last = { x: it.x, y: it.y }; });
    assert.ok(Math.hypot(last.x - (at.x - clear(me)), last.y - at.y) < 3 * S, `${id}: ends at ${last.x}, ${last.y}`);
    assert.ok(specks().length > 5, 'it bursts there');
    const seen = [];
    await goesOn(() => doing, () => { if (doing) { seen.push(me.pose.eyes); assert.ok(me.jump < 1.5 * me.s, 'it doesn\'t laugh'); } });
    assert.equal(seen[4], looksAt(me, desk.mouse.at));
    assert.ok(seen.includes('down'), `${id}: ${[...new Set(seen)]}`);
    await desk.play(200);
    assert.deepEqual(leftOn(me), []);
  }
});

test('a pointer that comes to meet the ball gets it there, and still not over its tip', async () => {
  await page();
  const me = desk.me('clawd');
  desk.every = 16;
  assert.ok(await untilThrown(40 * SECOND));
  let least = Infinity, last = null;
  for (let k = 0; flying() && k < 100; k++) {
    const { x, y } = flying(), { x: a, y: b } = desk.mouse.at, far = Math.hypot(x - a, y - b);
    desk.mouse.to({ x: a + (x - a) / far * 10, y: b + (y - b) / far * 10 });
    await desk.play(16);
    if (flying()) { last = flying(); least = Math.min(least, Math.hypot(last.x - desk.mouse.at.x, last.y - desk.mouse.at.y)); }
  }
  assert.ok(least >= clear(me) - 11, `${least} from the tip`);        // (that far the tip went by itself)
  assert.ok(last.x < 600, `it got it at ${last.x}, on its way`);
  let hops = 0;
  await goesOn(() => doing, () => { hops = Math.max(hops, me.jump); });
  assert.ok(hops > 1.5 * me.s, 'and laughs');
});

test('three times in a snowfall at most, by all of them together, some time apart, and never where nobody gets together', async () => {
  await page('clawd');
  const at = [];
  for (let k = 0; k < 40; k++) {
    if (await untilThrown(12 * SECOND)) {
      at.push(desk.world.now); while (flying()) await desk.play(32);
      // (It made that one of the snow it stood in: now it stands where there is some.)
      await desk.play(2 * SECOND); desk.world.place('clawd', 'w0:top', 300 + 60 * (at.length % 5));
    }
    // (The pointer moves on a little, or it would be left alone after a while.)
    await desk.mouse.moves([{ x: 640 + 20 * (k % 2), y: 600, ms: 300 }]);
    desk.hears({ type: 'activity' }); await desk.play(200);
  }
  assert.ok(at.length <= teases.most, `${at.length} times`);
  assert.ok(at.length >= 2, `${at.length} times`);
  for (let i = 1; i < at.length; i++) assert.ok(at[i] - at[i - 1] >= teases.again, `${at[i] - at[i - 1]} ms apart`);
  await page('clawd'); pace.gatherings = 'never';
  assert.equal(await untilThrown(30 * SECOND), false);
});

test('not while the person works, nor right after, nor for a pointer that has rested for long, that is not here or can\'t hover', async () => {
  const never = async (what, each, ms = 20 * SECOND) => { assert.equal(await untilThrown(ms, each), false, what); };
  await page(); await never('typing', () => desk.hears({ type: 'key' }));
  await page(); await never('scrolling', () => desk.hears({ type: 'activity' }));
  await page(); await never('working where only the computer knows of it', () => desk.hears({ type: 'idle', worked: 0 }));
  await page(); await never('moving about', () => desk.mouse.to({ x: 660 + 30 * Math.sin(desk.world.now / 200), y: 600 }));
  await page(); desk.mouse.out(); await never('gone');
  // It has rested for long, before there is any snow to stand in.
  await page('clawd', { snow: false });
  await desk.play(teases.moved);
  desk.snows(); await desk.lie();
  await never('left alone');
});

test('not at a pointer that rests right beside it: that is for a ball to take', async () => {
  const { offers } = SNOW_WEATHER, { until } = offers;
  offers.until = 0;                                          // (nobody makes it one here)
  try {
    for (const [far, does] of [[20, false], [24, false], [30, true]]) {
      await page('clawd', { at: { x: 300 + far * S, y: 400 } });
      assert.equal(await untilThrown(10 * SECOND), does, `${far} units away`);
    }
  } finally { offers.until = until; }
});

test('not with less motion, with a window over the whole page, with snowballs or one of its switches off', async () => {
  const never = async what => { assert.equal(await untilThrown(15 * SECOND), false, what); };
  const had = globalThis.matchMedia;
  try {
    globalThis.matchMedia = () => ({ matches: true, addEventListener() {}, removeEventListener() {} });
    await page(); await never('less motion');
  } finally { if (had) globalThis.matchMedia = had; else delete globalThis.matchMedia; }
  await page('clawd', { windows: [[0, 1600, 0, 900], ...WINDOWS], on: 'w1:top' }); await never('a film');
  await page('clawd', { windows: [[0, 1600, 0, 900], ...WINDOWS], on: 'w1:top' }); desk.choose({ overFull: true }); await never('a film that it snows in front of');
  await page(); desk.choose({ balls: false }); await never('no snowballs');
  // (Playing with the pointer is off for most from the start, and that isn't meant: only for one that does it from the start it can be switched off.)
  for (const [id, what] of [['neko', 'pointer'], ['clawd', 'weather']]) { await page(id); desk.runtime.setCompanion(id, { does: { [what]: false } }); assert.equal(desk.me(id).does[what], false); await never(what); }
  await page('neko'); assert.equal(await untilThrown(40 * SECOND), true, 'else it does');
});

test('the person begins to work while it is in the air, with a key, a click, the wheel or a drag: it is gone at once, and nothing bursts', async () => {
  const works = {
    'a key': () => desk.hears({ type: 'key' }), 'the wheel': () => desk.hears({ type: 'activity', wheel: true, x: 740, y: 680 }),
    'a click': () => { desk.hears({ type: 'activity' }); desk.mouse.down(); desk.mouse.up(); },
    'a drag': () => desk.hears({ type: 'move', pointerId: 1, x: 742, y: 682, pressed: true }),
    'work in another program': () => desk.hears({ type: 'idle', ms: 0, worked: 0 }),
  };
  for (const [what, work] of Object.entries(works)) {
    await page('clawd', { at: { x: 740, y: 680 } });
    assert.ok(await untilThrown(40 * SECOND));
    await desk.play(100);
    assert.ok(flying());
    work();
    await desk.play(64);
    assert.deepEqual([flying(), specks().length], [undefined, 0], what);
    await desk.play(2 * SECOND);
    assert.deepEqual([leftOn(desk.me('clawd')), desk.left().length], [[], 0], what);
  }
});

test('and before it is thrown: it lets the ball drop', async () => {
  await page();
  await desk.until(() => { asks(); return [...props].some(o => o.kind === 'snowball'); }, 40 * SECOND);
  desk.hears({ type: 'key' });
  let flew = false;
  await goesOn(() => doing, () => { flew ||= !!flying(); });
  assert.deepEqual([flew, desk.left().length], [false, 0]);
});

test('switched off, picked up or its window closed in the middle of it, nothing is left of it on anybody', async () => {
  for (const [what, ends] of [['off', () => desk.choose({ kind: 'off' })], ['picked up', () => { const { l, r, t, b } = desk.me('clawd').bbox; assert.ok(desk.mouse.press({ x: (l + r) / 2, y: (t + b) / 2 })); desk.mouse.to({ x: 300, y: 300 }); desk.mouse.up(); }], ['closed', () => desk.let([[], WINDOWS[1]])]]) for (const after of [300, 900, 1700]) {
    await page('clawd', { at: { x: 700, y: 600 } });
    const me = desk.me('clawd');
    await desk.until(() => { asks(); return [...props].some(o => o.owner === me && o.kind === 'snowball'); }, 40 * SECOND);
    await desk.play(after);
    ends();
    await desk.play(6 * SECOND);
    assert.deepEqual([[...props].filter(o => o.kind === 'snowball').length, me.rot], [0, 0], `${what} after ${after} ms`);
  }
});

test('ended at any moment, with every kind of body, nothing is left of it on anybody', async () => {
  const middle = me => ({ x: (me.bbox.l + me.bbox.r) / 2, y: (me.bbox.t + me.bbox.b) / 2 });
  const ends = {
    'picked up': id => { const at = middle(desk.me(id)); desk.mouse.to(at); if (desk.mouse.down() === id) desk.mouse.to({ x: 500, y: 250 }); desk.mouse.up(); },
    'its window moved': () => desk.let([[260, 820, 380, 660], WINDOWS[1]]),
    'its window closed': () => desk.let([[], WINDOWS[1]]),
    'no weather': () => desk.choose({ kind: 'off' }),
    'no snowballs': () => desk.choose({ balls: false }),
    'another size': () => desk.runtime.setOptions({ size: 6 }),
  };
  const wrong = [], moments = [80, 500, 900, 1500, 1900, 2150, 2400, 2900, 3500];
  let k = 0;
  for (const id of ['clawd', 'chrome', 'bit', 'ghost', 'docker', 'tux', 'clippy']) for (const [how, end] of Object.entries(ends)) {
    // (Every body with every end, and every end at every moment.)
    const after = moments[k++ % moments.length];
    await page(id);
    await begins();
    await desk.play(after);
    await end(id);
    const me = desk.me(id);
    await desk.until(() => !leftOn(me).length && !desk.left().length && !doing, 20 * SECOND).catch(() => {});
    if (leftOn(me).length || desk.left().length || doing) wrong.push(`${id}, ${how} after ${after}: ${leftOn(me)} ${desk.left().length}`);
  }
  assert.deepEqual(wrong, []);
});

const PARTS = 3;
for (let part = 0; part < PARTS; part++) test(`everybody can, whatever its body, with its eyes on the pointer, and is itself again (${part + 1} of ${PARTS})`, async () => {
  const wrong = [];
  for (const id of ids.filter((id, i) => i % PARTS === part && designs[id].does?.weather !== false)) {
    await page(id);
    const me = desk.me(id);
    if (!await untilThrown(40 * SECOND)) { wrong.push(`${id} threw none`); continue; }
    await goesOn(() => doing, () => { if (doing && flying() && me.pose.eyes !== looksAt(me, desk.mouse.at)) wrong.push(`${id} looks ${me.pose.eyes}`); });
    await desk.play(300);
    if (leftOn(me).length || desk.left().length) wrong.push(`${id}: ${leftOn(me)} ${desk.left().length}`);
  }
  assert.deepEqual(wrong, []);
});
