// A snowball at the glass (engine/weather/glass.js): every second one that somebody throws back at the person flies out of the screen, bursts beside its thrower, sticks there for a moment, slides down and is gone. That
// it is never where the pointer is, takes no click and doesn't stay when the person works; and the choice "Snow thrown at you". In the real runtime with real throws.   node --test tools/weather-glass.test.mjs
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { snowballDesk } from './lib/snowball-desk.mjs';
import { leftOn } from './lib/left-on.mjs';
import { hooks } from '../engine/hooks.js';
import { splashOf } from '../engine/weather/glass.js';
import { SNOW_WEATHER } from '../engine/weather/snow.js';
import { SNOW_AT_YOU } from '../engine/weather-options.js';

const { glass: own, back, teases, colors } = SNOW_WEATHER, S = 4, SECOND = 1000, REST = { x: 1280, y: 330 };
let desk = null;
const closes = async () => { const wrong = desk?.errors ?? []; await desk?.close(); desk = null; assert.deepEqual(wrong.map(String), []); };
afterEach(closes);
const me = (id = 'clawd') => desk.me(id), glass = () => hooks.weather.glass(), regions = () => JSON.stringify(desk.boxes());

// The person takes a ball and hits somebody with it, and the pointer goes to where it rests.
async function hits(id = 'clawd', rest = REST) {
  await desk.aBall();
  assert.deepEqual(await desk.grab(), { thing: 'snowball' });
  await desk.throwsAt(id, { from: -200 });
  await desk.until(() => !desk.ball(), 8 * SECOND);
  await desk.mouse.moves([{ ...rest, ms: 300 }]);
}
// One threw one back already (beside the pointer), and the next one goes against the glass: up to that moment.
async function untilHit({ at = 1000, id = 'clawd', rest, others = [], ...more } = {}) {
  await closes();
  desk = await snowballDesk([id, ...others], { every: 50, options: { activity: 'background', gatherings: 'never' }, ...more });
  desk.world.place(id, 'w0:top', at);
  for (const [i, other] of others.entries()) desk.world.place(other, 'w0:top', 300 + 80 * i);
  await hits(id);
  await desk.until(() => desk.ball()?.let === 'gently', 12 * SECOND);
  assert.equal(glass().burst, 0, 'the first one comes back to the pointer');
  await desk.until(() => me(id).idle, 20 * SECOND);
  await desk.play(back.again);
  desk.world.place(id, 'w0:top', at);
  desk.every = 16;
  await hits(id, rest);
}
const flies = () => desk.until(() => glass().ball || me().idle, 20 * SECOND).then(() => glass().ball);
const bursts = () => desk.until(() => glass().burst || (me().idle && !glass().ball), 20 * SECOND).then(() => glass().splashes[0]);
// The squares that show now, page pixels: [x, y] of the middle of each.
const cellsOf = one => one.cells.map(({ c, r }) => [one.x + (c + 0.5) * S / 2, one.y + (r + 0.5) * S / 2]);

test('the second one grows on its way, bursts beside its thrower, sticks there, slides down and is gone, and its thrower laughs', async () => {
  await untilHit();
  const ball = await flies(), sizes = [];
  assert.ok(ball, 'none flew');
  await desk.until(() => { if (glass().ball) sizes.push(glass().ball.r); return glass().burst; }, 3 * SECOND);
  assert.ok(sizes.every((r, i) => !i || r >= sizes[i - 1]) && sizes.at(-1) > 1.5 * sizes[0], `it grows: ${sizes.map(r => r.toFixed(1))}`);
  const [one] = glass().splashes, from = desk.world.now, { l, r, t, b } = glass().boxAt(one), { bbox } = me();
  assert.ok(!(bbox.l < r && bbox.r > l && bbox.t < b && bbox.b > t), 'not on its thrower');
  assert.ok(Math.hypot(one.x - me().x, one.y - me().y) < 90 * S, 'close enough to see whose it was');
  let jumps = 0;
  const much = one.cells.length;
  await desk.until(() => { jumps = Math.max(jumps, me().jump); return desk.world.now >= from + own.stays - 100; }, own.stays);
  assert.equal(glass().splashes[0].cells.length, much, 'all of it sticks there at first');
  assert.ok(jumps > 0, 'it bounces with laughter');
  await desk.until(() => !glass().splashes.length, own.falls + SECOND);
  const took = desk.world.now - from;
  assert.ok(took > own.stays + 0.5 * own.falls && took <= own.stays + own.falls + 50, `gone after ${took} ms`);
  await desk.until(() => me().idle, 5 * SECOND);
  assert.deepEqual(leftOn(me()), [], 'nothing stays on it');
});

test('it is never where the pointer is, also when that rests where it would go to first', async () => {
  let seen = 0;
  for (const rest of [REST, { x: 1000 + 34 * S, y: 520 - 34 * S }, { x: 1000 - 40 * S, y: 520 - 30 * S }, { x: 1010, y: 400 }]) {
    await untilHit({ rest });
    const one = await bursts();
    if (!one) continue;                                    // (no free place: then it was thrown to the pointer or held out)
    seen++;
    const { l, r, t, b } = glass().boxAt(one);
    assert.ok(rest.x < l || rest.x > r || rest.y < t || rest.y > b, `the pointer rests at ${rest.x}, ${rest.y}, it burst at ${one.x}, ${one.y}`);
    const least = Math.min(...cellsOf(one).map(([x, y]) => Math.hypot(x - rest.x, y - rest.y)));
    assert.ok(least > own.wipes * S, `${least} from the pointer`);
  }
  assert.ok(seen >= 3, `${seen} of 4 had a place`);
});

test('it takes no click: nothing that can be grabbed is there because of it', async () => {
  await untilHit();
  const before = regions();
  assert.ok(await bursts());
  await desk.play(300);
  assert.equal(regions(), before);
});

test('what the pointer comes to comes off, all along its way, and the rest sticks there', async () => {
  await untilHit();
  const one = await bursts(), much = one.cells.length, { x, y } = one;
  await desk.mouse.moves([{ x: x + 20 * S, y, ms: 100 }]);
  assert.equal(glass().splashes[0].cells.length, much, 'nothing comes off before the pointer is there');
  await desk.mouse.moves([{ x: x - 20 * S, y, ms: 60 }]);
  await desk.play(50);
  const left = cellsOf(glass().splashes[0]);
  assert.ok(left.length > 0 && left.length < 0.8 * much, `${left.length} of ${much} are left`);
  assert.ok(left.every(([, cy]) => Math.abs(cy - y) > (own.wipes - 1) * S), 'nothing is left on its way');
});

test('when the person works one on its way falls apart, and one that sticks there is gone at once', async () => {
  await untilHit();
  const ball = await flies();
  desk.hears({ type: 'key' });
  await desk.play(own.flies + 200);
  assert.equal(ball.state, 'lost'); assert.equal(glass().burst, 0);
  await untilHit();
  assert.ok(await bursts());
  await desk.play(200);
  desk.hears({ type: 'key' });
  await desk.play(own.sooner + 50);
  assert.equal(glass().splashes.length, 0);
});

test('its thrower taken away while it flies: it bursts all the same, and goes', async () => {
  await untilHit({ others: ['bit'] });
  const ball = await flies();
  assert.ok(ball);
  const { gen } = me();
  desk.runtime.setOptions({ companions: ['bit'] });
  await desk.until(() => ball.state !== 'flying', own.flies + 200);
  assert.equal(ball.state, 'burst');
  assert.notEqual(desk.me('clawd')?.gen, gen, 'it does something else, or is gone');
  await desk.until(() => !glass().splashes.length, own.stays + own.falls + 200);
});

test('with less motion, or a window over the whole page, none goes against the glass', async () => {
  const had = globalThis.matchMedia;
  try {
    globalThis.matchMedia = () => ({ matches: true, addEventListener() {}, removeEventListener() {} });
    await untilHit();
    await desk.until(() => { assert.equal(glass().ball, null); return me().idle; }, 30 * SECOND);
    assert.equal(glass().burst, 0);
  } finally { if (had) globalThis.matchMedia = had; else delete globalThis.matchMedia; }
  // (A window comes over all of it while it flies.)
  await untilHit();
  const ball = await flies();
  desk.let([[200, 1400, 520], [0, 1600, 0, 900]]);
  await desk.play(own.flies + 200);
  assert.equal(ball.state, 'lost'); assert.equal(glass().burst, 0);
});

test('"Snow thrown at you": off, nobody throws at the pointer or the glass or back, and one that was hit holds its ball out; small and all, as ever', async () => {
  await closes();
  desk = await snowballDesk(['clawd'], { every: 50, options: { activity: 'background', gatherings: 'never' } });
  desk.world.place('clawd', 'w0:top', 1000);
  assert.equal(desk.runtime.getOptions().weather.atYou, 'all', 'it starts on all');
  desk.choose({ atYou: 'off' });
  for (let k = 0; k < 2; k++) {
    await hits();
    let held = false;
    await desk.until(() => { assert.notEqual(desk.ball()?.let, 'gently', 'none comes back'); held ||= !!desk.ball()?.offer?.ready; return me().idle || held; }, 30 * SECOND);
    assert.ok(held, 'it holds it out');
    await desk.until(() => me().idle && !desk.ball(), 40 * SECOND);
    await desk.play(back.again);
    desk.world.place('clawd', 'w0:top', 1000);
  }
  assert.equal(glass().burst, 0);
  // Switched off while one sticks there, that is gone.
  await untilHit();
  assert.ok(await bursts());
  desk.choose({ atYou: 'off' });
  await desk.play(50);
  assert.equal(glass().splashes.length, 0);
});

test('a choice only a newer version knows stays saved and counts as all', async () => {
  await closes();
  desk = await snowballDesk(['clawd'], { every: 50 });
  for (const atYou of SNOW_AT_YOU) { desk.choose({ atYou }); assert.equal(desk.runtime.getOptions().weather.atYou, atYou); }
  desk.choose({ atYou: 'huge' });
  assert.equal(desk.runtime.getOptions().weather.atYou, 'all');
  assert.equal(desk.runtime.inspect.weatherChoice().atYou, 'huge');
});

test('a burst one is one clump with arms and drops round it, no larger than it says, in the colors of the ball', () => {
  let seed = 11;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647, R = own.size * 2, tones = new Set([...colors.ball.rim, ...colors.ball.turns, colors.top]);
  for (let k = 0; k < 40; k++) {
    const cells = splashOf(R, { arms: own.arms, colors: colors.ball, top: colors.top }, random), all = new Map(cells.map(([c, r]) => [`${c},${r}`, [c, r]]));
    assert.ok(cells.every(([c, r, color, thick]) => Math.hypot(c + 0.5, r + 0.5) <= 1.16 * R && tones.has(color) && thick > 0 && thick <= 1));
    const seen = new Set(['0,0']), next = [[0, 0]];
    while (next.length) { const [c, r] = next.pop(); for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const key = `${c + dc},${r + dr}`; if (all.has(key) && !seen.has(key)) { seen.add(key); next.push([c + dc, r + dr]); } } }
    assert.ok(seen.size > 0.85 * cells.length, `${seen.size} of ${cells.length} hang together`);
  }
});
