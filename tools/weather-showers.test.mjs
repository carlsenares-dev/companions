// When it snows (engine/weather/showers.js): the same answer for whoever asks, its own time in every slot, the one asked
// for, and what fell in a stretch of time against asking moment by moment. node --test tools/weather-showers.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { showerAt, snowedBetween } from '../engine/weather/showers.js';
import { SNOW_WEATHER } from '../engine/weather/snow.js';

const SECOND = 1000, MINUTE = 60 * SECOND, SLOT = 20 * MINUTE;
const OFTEN = { rarely: 1 / 18, sometimes: 1 / 6, often: 1 / 3 };
const FIRST = Math.floor(Date.UTC(2026, 11, 22) / SLOT);     // (a slot of these days: the numbers are as large as in real life)
// The shower a slot has by itself, found by asking every ten seconds, or null.
function inSlot(slot, often) {
  for (let t = slot * SLOT; t < (slot + 1) * SLOT; t += 10 * SECOND) { const shower = showerAt(t, often, 0); if (shower) return shower; }
  return null;
}
const slots = (count, often) => Array.from({ length: count }, (_, i) => FIRST + i).map(slot => [slot, inSlot(slot, often)]);
const wet = slots(300, 'often').filter(([, shower]) => shower), dry = slots(300, 'often').filter(([, shower]) => !shower).map(([slot]) => slot);

test('the same question always gets the same answer, in whatever order it is asked', () => {
  const asked = Array.from({ length: 500 }, (_, i) => [FIRST * SLOT + i * 97 * SECOND, Object.keys(OFTEN)[i % 3], i % 5 ? 0 : FIRST * SLOT + i * 90 * SECOND]);
  const once = asked.map(q => showerAt(...q)), again = asked.toReversed().map(q => showerAt(...q)).toReversed();
  assert.deepEqual(again, once);
  assert.ok(once.some(Boolean) && once.some(s => !s));
});

test('a shower begins in the first ten minutes of its slot, lasts four to seven and stays within it', () => {
  assert.ok(wet.length > 60, `${wet.length} showers in 300 slots`);
  for (const [slot, { start, end, kind, wind }] of wet) {
    assert.ok(start >= slot * SLOT && start < slot * SLOT + 10 * MINUTE, 'begins in time');
    assert.ok(end - start >= 4 * MINUTE && end - start <= 7 * MINUTE, `lasts ${(end - start) / MINUTE} minutes`);
    assert.ok(end < (slot + 1) * SLOT);
    assert.equal(kind, 'snow');
    assert.ok(Math.abs(wind) <= 0.2);
    // Its start belongs to it, its end doesn't.
    assert.equal(showerAt(start - 1, 'often', 0), null);
    assert.deepEqual(showerAt(start, 'often', 0), showerAt(end - 1, 'often', 0));
    assert.equal(showerAt(end, 'often', 0), null);
  }
  const spread = of => { const all = wet.map(([slot, shower]) => of(shower, slot)); return Math.max(...all) - Math.min(...all); };
  assert.ok(spread((s, slot) => s.start - slot * SLOT) > 8 * MINUTE, 'they begin at different times');
  assert.ok(spread(s => s.end - s.start) > 2 * MINUTE, 'some are longer');
  assert.ok(spread(s => s.wind) > 0.3, 'the wind blows both ways');
});

test('of 100 000 slots as many have a shower as they should, and more often adds to the ones there are', () => {
  for (const [often, share] of Object.entries(OFTEN)) {
    let count = 0;
    // (Each lasts four minutes at least and begins in the first ten, so three looks find them all.)
    for (let slot = 0; slot < 100000; slot++) count += [3.9, 7.8, 10].some(minute => showerAt(slot * SLOT + minute * MINUTE, often, 0)) ? 1 : 0;
    assert.ok(Math.abs(count / 100000 - share) < 0.01, `${often}: ${count / 1000} %`);
  }
  for (const [slot, shower] of slots(300, 'rarely')) if (shower) assert.deepEqual(inSlot(slot, 'often'), shower);
});

test('one that was asked for lasts five minutes from then, and comes before the slot’s own', () => {
  const started = dry[0] * SLOT + 7 * MINUTE + 123, end = started + 5 * MINUTE;
  const { wind, ...shower } = showerAt(started, 'often', started);
  assert.deepEqual(shower, { start: started, end, kind: 'snow' });
  assert.ok(Math.abs(wind) <= 0.2);
  assert.deepEqual(showerAt(end - 1, 'often', started), { ...shower, wind });
  assert.equal(showerAt(end, 'often', started), null);
  assert.equal(showerAt(started - 1, 'often', started), null);
  const [, own] = wet[0], middle = own.start + MINUTE;
  assert.equal(showerAt(middle, 'often', middle - SECOND).start, middle - SECOND);
});

test('never asked for, or asked for in the future, changes nothing', () => {
  const [, own] = wet[0], within = own.start + MINUTE;
  for (const started of [0, within + 1, within + 5 * MINUTE, within + 1000 * SLOT]) {
    assert.deepEqual(showerAt(within, 'often', started), own, 'the slot has its own all the same');
    for (const slot of dry.slice(0, 20)) for (let m = 0; m < 20; m++) {
      const t = slot * SLOT + m * MINUTE;
      if (started === 0 || started > t) assert.equal(showerAt(t, 'often', started), null);
    }
  }
  assert.equal(showerAt(MINUTE, 'no such word', 0), null);
  assert.equal(showerAt(MINUTE, 'no such word', 2 * MINUTE), null);
});

test('what fell in a stretch of time is what asking every second finds', () => {
  let several = 0, both = 0;
  for (let i = 0; i < 60; i++) {
    const often = Object.keys(OFTEN)[i % 3], from = (FIRST + i * 7) * SLOT + i * 37 * SECOND + i, to = from + (i % 4 + 1) * 21 * MINUTE + 11;
    const started = i % 2 ? from - 3 * MINUTE + i * 53 * SECOND : 0;
    const { seconds, last, parts } = snowedBetween(from, to, often, started);
    for (let t = from; t < to; t += SECOND) assert.equal(parts.some(p => t >= p.start && t < p.end), showerAt(t, often, started) !== null, `${i}: ${(t - from) / SECOND} s in`);
    let sum = 0, before = from - 1;
    for (const { start, end } of parts) {
      assert.ok(start > before && end > start && end <= to, 'in order, apart from each other, within the stretch');
      if (start > from) assert.equal(showerAt(start - 1, often, started), null, 'to the millisecond');
      if (end < to) assert.equal(showerAt(end, often, started), null, 'to the millisecond');
      assert.ok(showerAt(start, often, started) && showerAt(end - 1, often, started));
      sum += (end - start) / SECOND; before = end;
    }
    assert.ok(Math.abs(seconds - sum) < 1e-6);
    assert.equal(last, parts.length ? parts.at(-1).end : null);
    several += parts.length > 1; both += parts.length > 0 && started > 0;
  }
  assert.ok(several > 5 && both > 5, 'stretches with several showers, and with one asked for, were among them');
});

test('two that overlap count once, and nothing fell where it stayed dry', () => {
  const [slot, own] = wet[0], started = own.end - MINUTE, from = slot * SLOT, to = started + 10 * MINUTE;
  const alone = snowedBetween(from, own.end + 1, 'often', 0);
  assert.deepEqual(alone, { seconds: (own.end - own.start) / SECOND, last: own.end, parts: [{ start: own.start, end: own.end }] });
  const joined = snowedBetween(from, started + 5 * MINUTE, 'often', started);
  assert.deepEqual(joined.parts, [{ start: own.start, end: started + 5 * MINUTE }]);
  assert.equal(joined.seconds, (started + 5 * MINUTE - own.start) / SECOND);
  assert.ok(snowedBetween(from, to, 'often', started).seconds >= joined.seconds);
  assert.deepEqual(snowedBetween(dry[0] * SLOT, (dry[0] + 1) * SLOT, 'often', 0), { seconds: 0, last: null, parts: [] });
  assert.deepEqual(snowedBetween(own.start, own.start, 'often', 0), { seconds: 0, last: null, parts: [] });
});

test('how often it comes has a number for each of the three words', () => assert.deepEqual(Object.keys(SNOW_WEATHER.showers.share), Object.keys(OFTEN)));
