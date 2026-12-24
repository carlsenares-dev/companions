// A snowball for the pointer, and one for the window somebody types in (engine/weather/teasing.js): when somebody throws one, where it bursts, and that it is never in the person's way. In the real runtime with
// the real snow.   node --test tools/weather-teasing.test.mjs
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { snowballDesk } from './lib/snowball-desk.mjs';
import { pace } from '../engine/activity.js';
import { isCurrent } from '../engine/core.js';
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

test('one in the snow throws a ball that bursts beside the tip of a resting pointer, on its own side, with a few specks and nothing left', async () => {
  for (const [id, x, at] of [['clawd', 300, { x: 700, y: 560 }], ['bit', 700, { x: 300, y: 600 }], ['snail', 300, { x: 680, y: 480 }], ['cat', 470, { x: 474, y: 745 }]]) {
    await page(id, { x, at });
    const me = desk.me(id), before = desk.snow(200, 760);
    assert.ok(await untilThrown(40 * SECOND), `${id} threw none`);
    let last = null, least = Infinity, most = 0;
    while (flying()) { const { x, y } = flying(); last = { x, y }; least = Math.min(least, Math.hypot(x - at.x, y - at.y) / S); most = Math.max(most, fx.count()); await desk.play(16); }
    const specks = fx.count();
    assert.ok(least >= teases.beside - 2.5, `${id}: ${least} units from the tip`);
    assert.ok(Math.hypot(last.x - at.x, last.y - at.y) / S < teases.beside + 12, `${id}: it ends beside it`);
    if (Math.abs(me.x - at.x) > 2 * teases.beside * S) assert.ok((last.x - at.x) * (me.x - at.x) > 0, `${id}: on its side`);
    assert.ok(specks >= 5 && specks <= 12, `${id}: ${specks} specks`);
    await desk.play(teases.bursts + 60);
    if (!me.design.moves?.hop) assert.equal(fx.count(), 0, `${id}: and they are gone`);      // (Bit hops for joy in its own way, with some of its own)
    assert.ok(desk.snow(200, 760) >= before - 6, 'no snow anywhere else');
  }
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

test('not with less motion, with a window over the whole page, with snowballs or one of its switches off', async () => {
  const never = async what => { assert.equal(await untilThrown(15 * SECOND), false, what); };
  const had = globalThis.matchMedia;
  try {
    globalThis.matchMedia = () => ({ matches: true, addEventListener() {}, removeEventListener() {} });
    await page(); await never('less motion');
  } finally { if (had) globalThis.matchMedia = had; else delete globalThis.matchMedia; }
  await page('clawd', { windows: [[0, 1600, 0, 900], ...WINDOWS], on: 'w1:top' }); await never('a film');
  await page(); desk.choose({ balls: false }); await never('no snowballs');
  // (Playing with the pointer is off for most from the start, and that isn't meant: only for one that does it from the start it can be switched off.)
  for (const [id, what] of [['neko', 'pointer'], ['clawd', 'weather']]) { await page(id); desk.runtime.setCompanion(id, { does: { [what]: false } }); assert.equal(desk.me(id).does[what], false); await never(what); }
  await page('neko'); assert.equal(await untilThrown(40 * SECOND), true, 'else it does');
});

test('the person begins to work while it is in the air: it is gone at once, and nothing bursts', async () => {
  await page('clawd', { at: { x: 740, y: 680 } });
  assert.ok(await untilThrown(40 * SECOND));
  await desk.play(100);
  assert.ok(flying());
  desk.hears({ type: 'key' });
  await desk.play(64);
  assert.deepEqual([flying(), fx.count()], [undefined, 0]);
  await desk.play(2 * SECOND);
  assert.deepEqual([desk.me('clawd').rot, desk.left().length], [0, 0]);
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

test('typing in a window the host knows brings a ball down on its top edge every five minutes at most, never over the window and not beside the pointer', async () => {
  // (The last pointer rests where the ball would come down.)
  for (const [on, owner, tip] of [[600, 'w1', { x: 1000, y: 640 }], [400, 'w0', { x: 1000, y: 640 }], [600, 'w1', { x: 860, y: 440 }]]) {
    await page('clawd', { x: on, at: tip });
    const [l, r, t] = WINDOWS[+owner[1]], at = [];
    let before = null;
    const types = () => desk.hears({ type: 'key', window: owner });
    for (const end = desk.world.now + 7 * MINUTE; desk.world.now < end;) {
      types();
      before = desk.snow(l, r, +owner[1]);
      if (!await untilThrown(2 * SECOND, types)) continue;
      at.push(desk.world.now);
      while (flying()) {
        const { x, y } = flying();
        assert.ok(!(x > l && x < r && y > t + S), `over the window at ${x}, ${y}`);
        assert.ok(Math.hypot(x - tip.x, y - tip.y) >= 20 * S - 1, `${owner}: ${Math.hypot(x - tip.x, y - tip.y) / S} units from the tip`);
        await desk.play(16); types();
      }
      assert.ok(desk.snow(l, r, +owner[1]) > before - 2, 'a little heap');
    }
    assert.ok(at.length >= 1 && at.length <= 2, `${owner}: ${at.length} in seven minutes`);
    if (at.length === 2) assert.ok(at[1] - at[0] >= teases.typing.every);
  }
});

test('keys that only stand for some input, or of a window nobody knows, bring none', async () => {
  for (const key of [{ type: 'key', guess: true, window: 'w1' }, { type: 'key' }, { type: 'key', window: 'gone' }]) {
    await page('clawd', { x: 600, at: { x: 1000, y: 640 } });
    assert.equal(await untilThrown(20 * SECOND, () => { desk.hears(key); desk.hears({ type: 'key' }); }), false, JSON.stringify(key));
  }
});
