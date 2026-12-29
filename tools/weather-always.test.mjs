// What lies there where it snows without a break or at own times (engine/weather/index.js, field.js, helpings.js), over days: how high it gets, what a page finds that slept or that opens later, and More snow. (A stop: tools/weather-long.test.mjs.)
// On a made-up desktop with a made-up clock.   node --test tools/weather-always.test.mjs
import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { env, open, close, MINUTE, SECOND, NOON } from './lib/snow-stage.mjs';
import { nextSnow, showerAt } from '../engine/weather/showers.js';

const HOUR = 60 * MINUTE, DAY = 24 * HOUR, WINDOWS = { a: [100, 300, 700, 700], b: [800, 400, 1500, 750] }, ON = ['a:top', 'b:top', 'floor'];
afterEach(close);
// A page that begins at `wall`, with that chosen already.
const opens = (wall, chosen) => open(WINDOWS, { deep: null, wall, chosen });
const lying = page => ON.flatMap(on => page.depths(on)), all = heights => heights.reduce((sum, h) => sum + h, 0), top = heights => Math.max(...heights);
const apart = (a, b) => Math.max(...a.map((h, c) => Math.abs(h - b[c])));

test('always: after an hour it is as high as it gets, and after four more nothing is any higher or lower, nor are there more flakes or heaps', async () => {
  for (const more of [{}, { piles: 'fast', overFull: true, more: 30 }]) {
    const page = await opens(NOON, { often: 'always', started: NOON, ...more }), seen = [];
    for (let h = 1; h <= 5; h++) {
      await page.pass(HOUR);
      let flakes = 0;
      for (let k = 0; k < 30; k++) { await page.play(SECOND, 100); flakes = Math.max(flakes, page.weather.counts().flakes); }
      seen.push({ heights: lying(page), flakes, heaps: page.weather.counts().heaps });
    }
    const [first, ...rest] = seen;
    assert.ok(top(first.heights) > 8 && top(first.heights) < 20, `${top(first.heights)} units`);
    // (A big snowfall has a second set of flakes: twice as many at most.)
    for (const { heights, flakes, heaps } of rest) assert.ok(apart(heights, first.heights) < 0.3 && heaps === first.heaps && flakes < 2.5 * first.flakes, `${apart(heights, first.heights)} units apart, ${flakes} flakes, ${heaps} heaps`);
    assert.deepEqual(page.errors, []);
  }
});

test('always: a page that slept for hours or days, and one that only opens then, have the snow of one that was there all the time', async () => {
  const chosen = { often: 'always', started: NOON }, long = 5 * HOUR + 17 * MINUTE;
  const awake = await opens(NOON, chosen);
  await awake.pass(long);
  const there = lying(awake);
  for (const ms of [long, 9 * DAY]) {
    const slept = await opens(NOON, chosen);
    await slept.pass(3 * MINUTE);
    const before = lying(slept);
    await slept.frame(33, ms - 3 * MINUTE);
    const after = lying(slept);
    assert.ok(after.every((h, c) => h > before[c] - 0.3), 'nothing melted meanwhile');
    assert.ok(apart(after, there) < 0.3 || all(after) > 0.9 * all(there), `${apart(after, there)} units`);
    const later = await opens(NOON + ms, chosen);
    assert.ok(apart(lying(later), there) < 0.3, `${apart(lying(later), there)} units`);
  }
});

test('a page that slept for hours while it snowed all the time keeps what lay there, also what somebody asked for on top: always, and in the middle of a long shower of own times', async () => {
  const start = nextSnow(NOON, NOON + DAY, '720/700', 0);
  for (const chosen of [{ often: 'always', started: start }, { often: '720/700', started: start + 10 * MINUTE }]) {
    const page = await opens(start, chosen);
    await page.pass(20 * MINUTE);
    const plain = all(lying(page));
    page.snow({ ...chosen, more: 12 }); await page.pass(MINUTE);
    const before = lying(page);
    assert.ok(all(before) > 1.4 * plain, `${all(before)} on top of ${plain}`);
    await page.frame(33, 6 * HOUR);
    assert.ok(showerAt(page.wall, '720/700', 0).start === start);
    assert.ok(lying(page).every((h, c) => h > before[c] - 0.5) && all(lying(page)) > 0.98 * all(before), `${chosen.often}: ${all(before)}, then ${all(lying(page))}`);
  }
});

test('own times: a page that opens between two showers finds what the last ones left, the same as one that slept until then; one where they are only just chosen finds nothing', async () => {
  for (const often of ['30/5', '20/8', '60/30']) {
    const start = nextSnow(NOON + DAY, NOON + 2 * DAY, often, 0), wall = showerAt(start, often, 0).end + 2 * MINUTE;
    assert.equal(showerAt(wall, often, 0), null);
    const later = await opens(wall, { often }), its = lying(later);
    assert.ok(all(its) > 300 && top(its) > 3, `${often}: ${all(its)}`);
    const slept = await opens(wall - 7 * HOUR, { often });
    await slept.frame(33, 7 * HOUR);
    assert.ok(Math.abs(all(lying(slept)) - all(its)) < 0.15 * all(its), `${all(lying(slept))} and ${all(its)}`);
    // (By chance none came all day; and then somebody chose.)
    const chose = await opens(wall, { often: 'rarely' });
    chose.snow({ often, started: 0 }); await chose.pass(10 * SECOND);
    assert.equal(all(lying(chose)), 0);
    // (Another size of the screen: it is all laid anew, from when they were chosen.)
    env.W -= 100; await chose.pass(10 * SECOND);
    assert.equal(all(lying(chose)), 0);
  }
});

test('always: More snow comes on top at any time, up to the highest there can be, and stays; a page that opens days later has it, too', async () => {
  const chosen = { often: 'always', started: NOON }, page = await opens(NOON, chosen);
  await page.pass(3 * HOUR);
  const tall = [all(lying(page))];
  for (const more of [1, 2, 3]) { page.snow({ ...chosen, more }); await page.pass(4 * SECOND, 100); tall.push(all(lying(page))); }
  assert.ok(tall.every((sum, i) => !i || sum > 1.03 * tall[i - 1]), `${tall}`);
  for (const [n, ms] of [[60, 4 * SECOND], [2000, 4 * SECOND], [2000, HOUR]]) { page.snow({ ...chosen, more: n }); await page.pass(ms, ms > MINUTE ? 1900 : 100); assert.ok(top(lying(page)) < 20, `${top(lying(page))} units with ${n}`); }
  const its = all(lying(page)), later = all(lying(await opens(page.wall + 4 * DAY, { ...chosen, more: 2000 }))), without = all(lying(await opens(page.wall + 4 * DAY, chosen)));
  assert.ok(Math.abs(later - its) < 0.03 * its && later > 1.3 * without, `${its}, ${later}, ${without}`);
});

test('own times: what was asked for on top of a long shower a page that opens has, too, hours later in it and while its snow still lies after it; none once that is gone', async () => {
  const often = '720/600', start = nextSnow(NOON, NOON + DAY, often, 0), { end } = showerAt(start, often, 0), started = start + 10 * MINUTE, chosen = { often, started };
  const page = await opens(started, chosen);
  page.snow({ ...chosen, more: 12 });
  const lies = [];
  for (const wall of [start + 3 * HOUR, end + 10 * MINUTE]) { await page.pass(wall - page.wall, 1900 * 4); lies.push([wall, all(lying(page))]); }
  for (const [wall, there] of lies) {
    const its = all(lying(await opens(wall, { ...chosen, more: 12 }))), without = all(lying(await opens(wall, chosen)));
    assert.ok(Math.abs(its - there) < 0.05 * there && its > 1.2 * without, `${(wall - start) / MINUTE} minutes in: ${its}, there ${there}, without ${without}`);
  }
  const gone = end + 56 * MINUTE;
  assert.deepEqual(lying(await opens(gone, { ...chosen, more: 12 })), lying(await opens(gone, chosen)));
});

test('always: now and then it is a big snowfall, with more flakes, and then an ordinary one again', async () => {
  const page = await opens(NOON, { often: 'always', started: NOON }), some = { true: [], false: [] };
  let runs = 0, before = false;
  for (let t = 0; t < 12 * HOUR; t += MINUTE) { await page.pass(MINUTE, 1900); const { big, flakes } = page.weather.counts(); some[big].push(flakes); runs += big && !before; before = big; }
  const mean = list => all(list) / list.length;
  assert.ok(runs >= 2 && runs <= 12, `${runs} of them`);
  assert.ok(mean(some.true) > 1.2 * mean(some.false) && some.true.length < 0.15 * some.false.length, `${mean(some.true)} flakes, else ${mean(some.false)}`);
});
