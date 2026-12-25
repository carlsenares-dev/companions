// How soon there is something to do in the snow as it really falls and lies, in drifts with little of it at first: the first snowball, a snowman, one made of flakes where none can
// lie, and what a Show me has. In the real runtime with the real snow.   node --test tools/weather-first.test.mjs
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { snowballDesk } from './lib/snowball-desk.mjs';
import { hooks } from '../engine/hooks.js';
import { props } from '../engine/stage.js';
import { SNOW_WEATHER } from '../engine/weather/snow.js';

const S = 4, SECOND = 1000, { offers, building } = SNOW_WEATHER, WINDOWS = [[60, 760, 520, 800], [820, 1540, 380, 700]], FULL = [[0, 1600, 0, 880]], HALF = [[0, 800, 0, 880]];                        // (down to the floor, on which companions stand)
building.late = 0;                                       // (each snowfall has a time of its own for it: here they all have the same)
let desk = null;
afterEach(async () => { const wrong = desk?.errors ?? []; await desk?.close(); desk = null; assert.deepEqual(wrong.map(String), []); });
const page = async (who, more = {}) => { await desk?.close(); desk = null; return desk = await snowballDesk(who, { every: 50, lies: null, windows: WINDOWS, ...more }); };
// Whether any snow lies on a window.
const lying = () => WINDOWS.some(([l, r], i) => { for (let x = l + 2; x < r; x += S) if (desk.depth(x, i) > 0) return true; return false; });
const under = me => (me.anchor ? hooks.weather?.depthAt?.(me.anchor.ledge, me.x) ?? 0 : 0);

test('within 90 seconds of the first snow that lies there is a snowball, with companions about or none that is free', async () => {
  for (const seed of ['a', 'b', 'c', 'd']) for (const alive of [true, false]) {
    await page(['clawd', 'bit'], { seed, alive });
    desk.snows({ bottom: false });                         // (as it is for whoever hasn't touched that switch)
    desk.world.place('clawd', 'w0:top', 300); desk.world.place('bit', 'w1:top', 1200);
    let first = null;
    while (!desk.ball()) {
      await desk.play(500); desk.world.touch();
      if (first === null && lying()) first = desk.world.now;
      assert.ok(first === null || desk.world.now - first < 90 * SECOND, `${seed}, ${alive ? 'about' : 'at rest'}: none after 90 s`);
    }
  }
});

test('after a hundred seconds of snow two on a window can build a snowman, and not sooner', async () => {
  let could = 0;
  for (const seed of ['a', 'b', 'c', 'd']) {
    await page(['clawd', 'bit'], { seed });
    desk.world.place('clawd', 'w0:top', 350); desk.world.place('bit', 'w0:top', 470);
    const builds = () => hooks.weather.builds(desk.me('clawd'), desk.me('bit'), 'any');
    const from = desk.world.now;
    await desk.play(100);
    desk.world.pass(building.first - 4 * SECOND); await desk.play(200);
    assert.equal(builds(), null, 'too early');
    desk.world.pass(24 * SECOND); await desk.play(200);
    assert.ok(desk.world.now - from < 2.1 * 60 * SECOND);
    if (builds()) could++;
  }
  assert.ok(could >= 3, `${could} of 4`);
});

test('where no edge can hold any snow somebody makes a ball of the flakes it catches, after half a minute of snow and once in a snowfall', async () => {
  await page(['clawd', 'duck'], { windows: HALF, snow: false, alive: true });
  desk.world.place('clawd', 'floor', 400); desk.world.place('duck', 'floor', 1100);
  await desk.play(500); desk.world.touch();
  const from = desk.world.now;
  desk.snows({ bottom: false });
  await desk.until(() => desk.ball(), 80 * SECOND);
  const after = desk.world.now - from;
  assert.ok(after >= offers.catches && after < 75 * SECOND, `after ${after} ms`);
  assert.equal(desk.ball().state, 'offered');
  assert.equal(under(desk.me('clawd')) + under(desk.me('duck')), 0);
  let again = 0;
  await desk.until(() => desk.ball()?.state !== 'offered', 30 * SECOND);
  for (const end = desk.world.now + 100 * SECOND; desk.world.now < end;) { await desk.play(500); desk.world.touch(); desk.mouse.to({ x: 5, y: 5 }); if (desk.ball()?.state === 'offered') again++; }
  assert.equal(again, 0, 'no second one of that kind');
});

test('behind windows that leave nothing to see of the snow nobody catches a flake, makes a ball or gets snow on its head', async () => {
  await page(['clawd', 'duck'], { windows: FULL, snow: false, alive: true });
  desk.world.place('clawd', 'floor', 400); desk.world.place('duck', 'floor', 1100);
  await desk.play(500); desk.world.touch();
  desk.snows({ bottom: false });
  await desk.play(20 * SECOND);                            // (its first moments are seen, whatever is in front)
  let most = 0;
  for (const end = desk.world.now + 150 * SECOND; desk.world.now < end;) { await desk.play(1000); desk.world.touch(); assert.equal(desk.ball(), null); for (const id of ['clawd', 'duck']) most = Math.max(most, hooks.weather.cap(desk.me(id)).length); }
  assert.equal(most, 0);
});

test('where only a tiny window can hold any, and never enough, somebody makes it of flakes, too, after a minute and a half', async () => {
  await page(['clawd', 'duck'], { windows: [...HALF, [780, 820, 400, 480]], snow: false, alive: true });
  desk.world.place('clawd', 'floor', 400); desk.world.place('duck', 'floor', 1100);
  await desk.play(500); desk.world.touch();
  const from = desk.world.now;
  desk.snows({ bottom: false });
  while (!desk.ball()) { await desk.play(500); desk.world.touch(); assert.ok(desk.world.now - from < 150 * SECOND, 'none after two and a half minutes'); }
  assert.ok(desk.world.now - from >= offers.late, `after ${desk.world.now - from} ms`);
  assert.equal(desk.ball().state, 'offered');
});

test('Show me with the weather off: from the bottom it goes up on a window first, there it snows more over that one, and after some seconds enough lies under it to play in', async () => {
  for (const [id, on, x] of [['clawd', 'floor', 790], ['bit', 'w1:top', 1000]]) {
    await page([id], { seed: id, snow: false });
    desk.world.place(id, on, x); await desk.play(500);
    const me = desk.me(id);
    let over = null, falls = null, deep = null;
    desk.runtime.showMe.play(id, 'weather').then(answer => { over = answer; });
    while (over === null) {
      await desk.play(100);
      if (hooks.weather?.falling?.()) falls ??= desk.world.now;
      if (falls !== null && !me.moving && under(me) >= SNOW_WEATHER.playing.deep) deep ??= { after: desk.world.now - falls, on: me.anchor.ledge.id, beside: [me.x - 200, me.x + 200].map(at => hooks.weather.depthAt(me.anchor.ledge, at)) };
    }
    assert.deepEqual(over, { played: true, reason: null }, id);
    assert.ok(deep, `${id}: none ever lay under it`);
    assert.match(deep.on, /^w\d:top$/, 'on a window');
    assert.ok(deep.after >= 3 * SECOND && deep.after <= 11 * SECOND, `${id}: after ${deep.after} ms`);
    assert.ok(deep.beside.every(units => units < 0.7), `not that much anywhere else: ${deep.beside}`);
    await desk.play(12 * SECOND);
    assert.equal(hooks.weather?.falling?.() ?? false, false, 'and it is over with it');
  }
});

test('Show me where no window has room for snow and none may lie at the bottom: it plays with a ball in the air, where it is', async () => {
  await page(['clawd'], { windows: FULL, snow: false });
  desk.world.place('clawd', 'floor', 500); await desk.play(500);
  const me = desk.me('clawd');
  let over = null, ball = false, most = 0;
  desk.runtime.showMe.play('clawd', 'weather').then(answer => { over = answer; });
  while (over === null) { await desk.play(100); most = Math.max(most, under(me)); ball ||= [...props].some(o => o.kind === 'snowball'); assert.equal(me.anchor?.ledge.id ?? 'floor', 'floor'); }
  assert.deepEqual([over.played, ball, most], [true, true, 0]);
});
