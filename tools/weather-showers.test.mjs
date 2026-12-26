// When it snows (engine/weather/showers.js): the same answer for whoever asks, its own time in every slot, the one asked
// for, and what fell in a stretch of time against asking moment by moment. node --test tools/weather-showers.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { beganAt, gustAt, nextSnow, showerAt, snowedBetween, snowsUntil, snowToStop, strengthAt } from '../engine/weather/showers.js';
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

test('a stop takes whole showers out of every clock query, including the ones that overlap or touch', () => {
  const { asked, builds } = SNOW_WEATHER.showers;
  for (const [slot, own] of wet) {
    const often = 'often', from = (slot - 1) * SLOT, to = (slot + 2) * SLOT;
    for (const started of [0, own.start - asked, own.start - 1, own.start, own.start + 1, own.end, own.end + 1]) {
      const request = started ? showerAt(started, 'never', started) : null;
      const natural = [slot - 1, slot, slot + 1].map(n => inSlot(n, often)).filter(Boolean);
      for (const ended of [0, own.start - 1, own.start, own.start + 1, own.end - 1, own.end, own.end + 1]) {
        const all = [request, ...natural].filter(s => s && s.start > ended), spans = [];
        for (const { start, end } of all.toSorted((a, b) => a.start - b.start)) {
          const last = spans.at(-1);
          if (last && last.end >= start) last.end = Math.max(last.end, end); else spans.push({ start, end });
        }
        const moments = new Set([from, to - 1]);
        for (const at of [ended, started, started + asked, ...natural.flatMap(s => [s.start, s.start + builds, s.end - builds, s.end])]) {
          for (const t of [at - 1, at, at + 1]) if (t >= from && t < to) moments.add(t);
        }
        for (const t of moments) {
          const here = spans.find(s => s.start <= t && t < s.end), before = spans.find(s => s.start <= t && t <= s.end);
          const active = all.filter(s => s.start <= t && t < s.end), why = `${t}, requested at ${started}, stopped at ${ended}`;
          assert.deepEqual(showerAt(t, often, started, ended), active[0] ?? null, why);
          assert.equal(strengthAt(t, often, started, ended), Math.max(0, ...active.filter(s => s.heavy).map(s => Math.min(1, (t - s.start) / builds, (s.end - t) / builds))), why);
          assert.equal(snowsUntil(t, often, started, ended), here?.end ?? t, why);
          assert.equal(beganAt(t, often, started, ended), before?.start ?? t, why);
          assert.equal(nextSnow(t, to, often, started, ended), here ? t : spans.find(s => s.start > t)?.start ?? to, why);
          const parts = spans.filter(s => s.end > t).map(s => ({ start: Math.max(t, s.start), end: s.end }));
          assert.deepEqual(snowedBetween(t, to, often, started, ended), { parts, seconds: parts.reduce((sum, s) => sum + (s.end - s.start) / SECOND, 0), last: parts.at(-1)?.end ?? null }, why);
        }
      }
    }
  }
});

test('the clock calls snow stoppable from its first millisecond until the last of it can melt', () => {
  const started = dry[0] * SLOT + 100, end = started + SNOW_WEATHER.showers.asked, { lies, melts } = SNOW_WEATHER.melting;
  const choice = { kind: 'snow', often: 'never', started, ended: 0 };
  assert.deepEqual(snowToStop(choice, started - 1), { canStop: false, changesAt: started });
  assert.equal(snowToStop(choice, started).canStop, true);
  assert.deepEqual(snowToStop(choice, end + 1), { canStop: true, changesAt: end + lies + melts });
  assert.equal(snowToStop(choice, end + lies + melts).canStop, false);
  assert.equal(snowToStop({ ...choice, ended: started }, started + 1).canStop, false);
});

// ---------- big snowfalls ----------
const YEAR = Math.round(365 * 24 * 60 / 20);
const big = (() => { const all = []; for (let slot = FIRST; all.length < 12; slot++) { const shower = inSlot(slot, 'often'); if (shower?.heavy) all.push(shower); } return all; })();
test('about one shower in six is a big snowfall, over a year of them, and only that says so', () => {
  let count = 0, heavy = 0;
  for (let slot = FIRST; slot < FIRST + YEAR; slot++) {
    const shower = [3.9, 7.8, 10].map(minute => showerAt(slot * SLOT + minute * MINUTE, 'often', 0)).find(Boolean);
    if (!shower) continue;
    count++; heavy += !!shower.heavy;
    assert.deepEqual(Object.keys(shower), ['start', 'end', 'kind', 'wind', ...(shower.heavy ? ['heavy'] : [])]);
    assert.ok(Math.abs(shower.wind) <= 0.2);
  }
  assert.ok(count > 8000 && Math.abs(heavy / count - 1 / 6) < 0.015, `${heavy} of ${count}`);
  // One that is asked for is one as often.
  let asked = 0;
  for (let i = 0; i < 6000; i++) { const started = FIRST * SLOT + i * 7919; asked += !!showerAt(started, 'often', started).heavy; }
  assert.ok(Math.abs(asked / 6000 - 1 / 6) < 0.02, `${asked} of 6000`);
});

test('how much there is of it: nothing at its first moment, all of it after 40 seconds, and nothing again at its end; an ordinary one has none', () => {
  for (const { start, end } of big) {
    const at = t => strengthAt(t, 'often', 0);
    assert.deepEqual([at(start - 1), at(start), at(start + 40 * SECOND), at((start + end) / 2), at(end - 40 * SECOND), at(end), at(end + MINUTE)], [0, 0, 1, 1, 1, 0, 0]);
    assert.ok(Math.abs(at(start + 20 * SECOND) - 0.5) < 1e-9 && Math.abs(at(end - 10 * SECOND) - 0.25) < 1e-9);
  }
  for (const [, { start, end, heavy }] of wet) if (!heavy) for (let t = start; t < end; t += 20 * SECOND) assert.equal(strengthAt(t, 'often', 0), 0);
  assert.equal(strengthAt(big[0].start + MINUTE, 'no such word', 0), 0);
});

test('where two are on, a big one and an ordinary one, either first, it has what the stronger one has, and never jumps', () => {
  // (One asked for at a moment that makes it big or not, before, in the middle of or near the end of one that comes by itself.)
  const asks = (from, heavy) => { let t = Math.floor(from); while (!!showerAt(t, 'often', t).heavy !== heavy) t++; return t; };
  const ordinary = wet.map(([, shower]) => shower).filter(shower => !shower.heavy).slice(0, 12);
  let least = 1, seen = 0;
  for (const [ones, others] of [[big, [true, false]], [ordinary, [true]]]) for (const { start, end } of ones) for (const heavy of others) for (const from of [start - 4 * MINUTE, start - 30 * SECOND, (start + end) / 2, end - 30 * SECOND]) {
    const started = asks(from, heavy);
    let before = strengthAt(Math.min(start, started) - SECOND, 'often', started);
    assert.equal(before, 0);
    for (let t = Math.min(start, started); t < Math.max(end, started + 5 * MINUTE) + SECOND; t += SECOND) {
      const now = strengthAt(t, 'often', started);
      assert.equal(now, Math.max(strengthAt(t, 'often', 0), strengthAt(t, 'no such word', started)));
      assert.ok(now >= 0 && now <= 1 && Math.abs(now - before) <= 1 / 40 + 1e-9, `from ${before} to ${now} within a second`);
      before = now; seen++;
    }
    // (An ordinary one asked for in the middle of a big one takes nothing from it.)
    if (ones === big && !heavy) least = Math.min(least, strengthAt((start + end) / 2 + SECOND, 'often', started));
  }
  assert.ok(seen > 20000);
  assert.equal(least, 1);
});

test('its gusts swell and drop slowly, eight seconds from one to the next, the way its own wind blows, 0.45 with that at most', () => {
  for (const wind of [0, 0.2, -0.2, 0.07]) {
    let before = gustAt(FIRST * SLOT, wind), most = 0, least = 1;
    for (let gust = 0; gust < 200; gust++) {
      let top = 0;
      for (let ms = 0; ms <= 8 * SECOND; ms += 50) {
        const now = gustAt(FIRST * SLOT + gust * 8 * SECOND + ms, wind);
        assert.ok(Math.abs(wind) + Math.abs(now) <= 0.45 + 1e-9 && now * (wind < 0 ? -1 : 1) >= 0);
        assert.ok(Math.abs(now - before) < 0.01, `${before} and 50 ms later ${now}`);
        top = Math.max(top, Math.abs(now)); before = now;
      }
      assert.ok(Math.abs(before) < 1e-6, 'none between two');
      most = Math.max(most, top); least = Math.min(least, top);
    }
    assert.ok(most > 0.93 * (0.45 - Math.abs(wind)) && least < 0.6 * (0.45 - Math.abs(wind)), `from ${least} to ${most}`);
  }
});
