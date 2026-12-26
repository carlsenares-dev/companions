// How soon there is something to do in the snow as it really falls and lies, in drifts with little of it at first: the first snowball, a snowman, neither where no snow can
// be seen, and what a Show me has. In the real runtime with the real snow.   node --test tools/weather-first.test.mjs
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { snowballDesk } from './lib/snowball-desk.mjs';
import { hooks } from '../engine/hooks.js';
import { props } from '../engine/stage.js';
import { SNOW_WEATHER } from '../engine/weather/snow.js';

const S = 4, SECOND = 1000, MINUTE = 60 * SECOND, { building } = SNOW_WEATHER, WINDOWS = [[60, 760, 520, 800], [820, 1540, 380, 700]], FULL = [[0, 1600, 0, 880]], HALF = [[0, 800, 0, 880]];                        // (down to the floor, on which companions stand)
building.late = 0;                                       // (each snowfall has a time of its own for it: here they all have the same)
let desk = null;
afterEach(async () => { const wrong = desk?.errors ?? []; await desk?.close(); desk = null; assert.deepEqual(wrong.map(String), []); });
const page = async (who, more = {}) => { await desk?.close(); desk = null; return desk = await snowballDesk(who, { every: 50, lies: null, windows: WINDOWS, ...more }); };
// Whether any snow lies on a window.
const lying = () => WINDOWS.some(([l, r], i) => { for (let x = l + 2; x < r; x += S) if (desk.depth(x, i) > 0) return true; return false; });
const under = me => (me.anchor ? hooks.weather?.depthAt?.(me.anchor.ledge, me.x) ?? 0 : 0);

test('within 90 seconds of the first snow that lies somebody holds a snowball out; with nobody free there is none', async () => {
  for (const seed of ['a', 'b', 'c', 'd']) {
    await page(['clawd', 'bit'], { seed, alive: true });
    desk.snows({ bottom: false });                         // (as it is for whoever hasn't touched that switch)
    desk.world.place('clawd', 'w0:top', 300); desk.world.place('bit', 'w1:top', 1200);
    let first = null;
    while (!desk.ball()) {
      await desk.play(500); desk.world.touch();
      if (first === null && lying()) first = desk.world.now;
      assert.ok(first === null || desk.world.now - first < 90 * SECOND, `${seed}: none after 90 s`);
    }
    assert.equal(desk.ball().state, 'offered');
  }
  await page(['clawd', 'bit'], { seed: 'a' });
  desk.snows({ bottom: false });
  desk.world.place('clawd', 'w0:top', 300); desk.world.place('bit', 'w1:top', 1200);
  for (const end = desk.world.now + 180 * SECOND; desk.world.now < end;) { await desk.play(500); desk.world.touch(); assert.equal(desk.ball(), null); }
  assert.ok(lying());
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

// Where no snow can be seen there is nothing to make a ball of, whatever comes down: none is given, thrown or made up of something else.
const balls = () => desk.ball() || [...props].some(o => o.kind === 'snowball');
for (const [what, windows] of Object.entries({ 'no edge can hold any snow': HALF, 'only a tiny window can hold any, and never enough': [...HALF, [780, 820, 400, 480]] })) test(`where ${what} nobody has a snowball, though it snows and they play in it`, async () => {
  let looks = 0;
  for (const seed of ['a', 'b']) {
    await page(['clawd', 'duck'], { windows, snow: false, alive: true, seed });
    desk.world.place('clawd', 'floor', 400); desk.world.place('duck', 'floor', 1100);
    await desk.play(500); desk.world.touch();
    desk.snows({ bottom: false });
    for (const end = desk.world.now + 4 * MINUTE; desk.world.now < end; await desk.play(100)) {
      desk.world.touch(); assert.equal(balls(), false, `${seed}: with ${under(desk.me('clawd'))} and ${under(desk.me('duck'))} units under them`);
      for (const id of ['clawd', 'duck']) if (hooks.weather?.cap(desk.me(id)).length) looks++;
    }
    desk.mouse.to({ x: desk.me('clawd').x + 60, y: 850 });
  }
  assert.ok(looks > 0, 'it snows on them');
});

test('behind windows that leave nothing to see of the snow nobody catches a flake, has a ball or gets snow on its head', async () => {
  await page(['clawd', 'duck'], { windows: FULL, snow: false, alive: true });
  desk.world.place('clawd', 'floor', 400); desk.world.place('duck', 'floor', 1100);
  await desk.play(500); desk.world.touch();
  desk.snows({ bottom: false });
  await desk.play(20 * SECOND);                            // (its first moments are seen, whatever is in front)
  let most = 0;
  for (const end = desk.world.now + 150 * SECOND; desk.world.now < end;) { await desk.play(1000); desk.world.touch(); assert.equal(desk.ball(), null); for (const id of ['clawd', 'duck']) most = Math.max(most, hooks.weather.cap(desk.me(id)).length); }
  assert.equal(most, 0);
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
