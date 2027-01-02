import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isAlways, knowsOften, oftenFor, ownTimes } from '../engine/weather-options.js';
import {
  beganAt, countedSince, gustAt, nextSnow, showerAt, snowedBetween, snowsUntil,
  snowToStop, strengthAt,
} from '../engine/weather/showers.js';

const SECOND = 1000, MINUTE = 60 * SECOND, HOUR = 60 * MINUTE, DAY = 24 * HOUR, YEAR = 365 * DAY;
const EPOCH = Date.UTC(2026, 0, 1), STORIES = 320, ASKED = 5 * MINUTE;
const unknown = ['future-frequency', '9/5', '30/31', '030/5', ' 30/5', 'always ', '', '721/1', '10/0', '10/1.5', '10/01'];

function randomFor(seed) {
  let state = Math.imul(seed, 0x9e3779b9);
  return (lo, hi) => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return lo + (state >>> 0) % (hi - lo + 1);
  };
}

function choice(seed, pick) {
  const every = [10, 30, 720, pick(10, 720)][seed % 4];
  const lasts = [1, every - 1, pick(1, every - 1)][seed % 3];
  const width = every * MINUTE;
  const from = Math.floor((EPOCH + pick(-12 * DAY, 12 * DAY) * 365) / width) * width;
  return { often: `${every}/${lasts}`, width, length: lasts * MINUTE, from };
}

// Find each natural shower separately, through the next wet clock reading and that reading's shower.
function naturalIn(from, width, length, often, story) {
  const to = from + width;
  const start = nextSnow(from, to, often, 0);
  assert.ok(start >= from && start <= to - length, `${story}, slot ${from}, start ${start}`);
  const { start: actual, end } = showerAt(start, often, 0) ?? {};
  assert.equal(actual, start, `${story}, at ${start}`);
  assert.equal(end, start + length, `${story}, at ${start}`);
  return { start, end };
}

function union(intervals) {
  const joined = [];
  for (const { start, end } of intervals.toSorted((a, b) => a.start - b.start)) {
    const last = joined.at(-1);
    if (last && last.end >= start) last.end = Math.max(last.end, end);
    else joined.push({ start, end });
  }
  return joined;
}

function byLooking(parts, from, to) {
  let ms = 0, last = null;
  for (const part of parts) {
    const start = Math.max(from, part.start), end = Math.min(to, part.end);
    if (end > start) { ms += end - start; last = end; }
  }
  return { ms, last };
}

function expectTotal(parts, from, to, often, started, ended, story) {
  const check = (a, b) => {
    const expected = byLooking(parts, a, b);
    const { seconds, last } = snowedBetween(a, b, often, started, ended);
    return { expected, seconds, last, agrees: Math.abs(seconds * SECOND - expected.ms) < 0.001 && last === expected.last };
  };
  if (check(from, to).agrees) return;
  // Reduce a failing interval while either half still reproduces the disagreement.
  while (to - from > 1) {
    const middle = Math.floor((from + to) / 2);
    if (!check(from, middle).agrees) to = middle;
    else if (!check(middle, to).agrees) from = middle;
    else break;
  }
  const { expected, seconds, last } = check(from, to);
  assert.fail(`${story}, [${from}, ${to}): got ${seconds}s ending ${last}, want ${expected.ms / SECOND}s ending ${expected.last}`);
}

test('own times put one varied shower entirely inside each clock stretch', () => {
  const offsets = new Set();
  for (let seed = 1; seed <= STORIES; seed++) {
    const { often, width, length, from } = choice(seed, randomFor(seed));
    const story = `seed ${seed}, ${often}`;
    for (const slot of [from, from + width, from + 2 * width]) {
      const { start, end } = naturalIn(slot, width, length, often, story);
      assert.equal(nextSnow(slot, start, often, 0), start, `${story}, limit at ${start}`);
      assert.equal(showerAt(end - 1, often, 0)?.start, start, `${story}, at ${end - 1}`);
      if (start > slot) assert.equal(showerAt(start - 1, often, 0), null, `${story}, at ${start - 1}`);
      if (end < slot + width) {
        assert.equal(showerAt(end, often, 0), null, `${story}, at ${end}`);
        assert.equal(nextSnow(end, slot + width, often, 0), slot + width, `${story}, after ${end}`);
      }
    }
    const window = Math.floor(from / (30 * MINUTE)) * 30 * MINUTE;
    offsets.add(naturalIn(window, 30 * MINUTE, 5 * MINUTE, '30/5', `seed ${seed}, 30/5`).start - window);
  }
  assert.ok(offsets.size > 2, 'seeds 1–320, 30/5: the offset varies between clock stretches');
});

test('own-time totals and last ends agree with every shower across short and five-week gaps', () => {
  for (let seed = 1; seed <= STORIES; seed++) {
    const pick = randomFor(seed);
    const { often, width, length, from } = choice(seed, pick);
    const story = `seed ${seed}, ${often}`;
    const gaps = [SECOND, width, pick(1, 21) * DAY, 35 * DAY];
    const first = naturalIn(from, width, length, often, story);
    const at = [first.start - 1, first.start, first.end - 1, first.end, from + width - 1][seed % 5];
    const to = at + gaps[Math.floor(seed / 5) % gaps.length];
    const started = [0, at - ASKED, at - 1, first.start, first.end, at + SECOND][seed % 6];
    const intervals = [];
    for (let slot = Math.floor(at / width) * width; slot < to; slot += width) {
      intervals.push(naturalIn(slot, width, length, often, story));
    }
    if (started) intervals.push({ start: started, end: started + ASKED });
    const parts = union(intervals);
    expectTotal(parts, at, at + 1, often, started, 0, `${story}, ask ${started || 'never'}`);
    expectTotal(parts, at, to, often, started, 0, `${story}, ask ${started || 'never'}`);
  }
});

test('a stop takes the entire own-time stretch and a later request adds its own shower', () => {
  for (let seed = 1; seed <= STORIES; seed++) {
    const pick = randomFor(seed);
    const { often, width, length, from } = choice(seed, pick);
    const story = `seed ${seed}, ${often}`;
    const first = naturalIn(from, width, length, often, story);
    const next = naturalIn(from + width, width, length, often, story);
    const ended = [from, Math.max(from, first.start - 1), first.start, first.end - 1,
      Math.min(first.end, from + width - 1), from + width - 1, from + pick(0, width - 1)][seed % 7];
    const started = [0, ended - 1, ended, ended + 1, next.start - ASKED + 1, next.start, next.end][Math.floor(seed / 7) % 7];
    const request = started > ended ? { start: started, end: started + ASKED } : null;
    const label = `${story}, stop ${ended}, ask ${started || 'never'}`;
    const third = naturalIn(from + 2 * width, width, length, often, story);
    const parts = union(request ? [next, third, request] : [next, third]);
    const at = new Set([ended, ended + 1, first.start - 1, first.start, first.end - 1, first.end,
      from + width - 1, from + width, next.start - 1, next.start, next.end - 1, next.end,
      started - 1, started, started + ASKED - 1, started + ASKED]);
    for (const t of at) {
      if (t < ended || t >= third.start) continue;
      const wet = parts.find(({ start, end }) => t >= start && t < end);
      const shower = request && t >= request.start && t < request.end ? request
        : t >= next.start && t < next.end ? next : null;
      const found = showerAt(t, often, started, ended);
      assert.deepEqual(found && { start: found.start, end: found.end }, shower, `${label}, at ${t}`);
      assert.equal(snowsUntil(t, often, started, ended), wet?.end ?? t, `${label}, until at ${t}`);
      if (wet) assert.equal(beganAt(t, often, started, ended), wet.start, `${label}, beginning at ${t}`);
    }
    expectTotal(parts, ended, third.start, often, started, ended, label);
  }
});

test('always and every full-width own time stay wet over years, except after a stop', { timeout: 5000 }, () => {
  for (let seed = 1; seed <= STORIES; seed++) {
    const pick = randomFor(seed), every = [10, 30, 720, pick(10, 720)][seed % 4];
    const origin = EPOCH + pick(-10, 10) * YEAR + pick(1, HOUR - 1);
    const stop = origin + pick(1, 6) * YEAR, restart = stop + pick(1, MINUTE);
    const to = restart + pick(5, 65) * YEAR + pick(1, HOUR);
    for (const [started, ended, from, wet] of [
      [0, 0, origin, true], [origin, 0, origin, true], [origin, stop, stop, false],
      [stop, stop, stop, false], [restart, stop, restart, true],
    ]) {
      const t = [from, from + 1, to - 1][seed % 3];
      assert.deepEqual(showerAt(t, `${every}/${every}`, started, ended), showerAt(t, 'always', started, ended),
        `seed ${seed}, ${every}/${every}, ask ${started}, stop ${ended}, at ${t}`);
      for (const often of ['always', `${every}/${every}`]) {
        const story = `seed ${seed}, ${often}, ask ${started}, stop ${ended}, [${from}, ${to})`;
        const shower = showerAt(t, often, started, ended);
        assert.equal(shower?.end ?? null, wet ? Infinity : null, story);
        if (wet && started) assert.equal(beganAt(t, often, started, ended), started, story);
        assert.equal(snowsUntil(t, often, started, ended), wet ? Infinity : t, story);
        assert.equal(nextSnow(t, to, often, started, ended), wet ? t : to, story);
        assert.equal(snowToStop({ kind: 'snow', often, started, ended }, t).canStop, wet, story);
        const { seconds, last } = snowedBetween(from, to, often, started, ended);
        assert.equal(seconds, wet ? (to - from) / SECOND : 0, story);
        assert.equal(last, wet ? to : null, story);
      }
    }
  }
});

test('the same clock readings give the same weather in either order and after unrelated queries', () => {
  for (let seed = 1; seed <= STORIES; seed++) {
    const pick = randomFor(seed);
    const { often: own, length, width, from } = choice(seed, pick);
    const { start, end } = naturalIn(from, width, length, own, `seed ${seed}, ${own}`);
    const often = [own, 'always', 'often', 'sometimes', 'rarely'][seed % 5];
    const started = seed % 2 ? start + 1 : 0, ended = seed % 3 ? 0 : start - 1;
    const moments = [start - 1, start, start + 1, end - 1, end, from + width];
    const read = t => {
      const { seconds, last } = snowedBetween(t, t + HOUR, often, started, ended);
      return [{ ...showerAt(t, often, started, ended) }, strengthAt(t, often, started, ended),
        snowsUntil(t, often, started, ended), nextSnow(t, t + DAY, often, started, ended), seconds, last];
    };
    const inOrder = moments.map(read);
    snowedBetween(from + 8 * YEAR, from + 8 * YEAR + DAY, 'always', 0);
    showerAt(from - 8 * YEAR, '10/1', 0);
    for (let i = moments.length - 1; i >= 0; i--) {
      assert.deepEqual(read(moments[i]), inOrder[i],
        `seed ${seed}, ${often}, ask ${started}, stop ${ended}, at ${moments[i]}`);
    }
  }
});

test('heavy snow comes and goes in always, with gusts that swell and drop', () => {
  const stride = 15 * SECOND;
  let full = 0;
  for (let seed = 1; seed <= STORIES; seed++) {
    const pick = randomFor(seed), from = EPOCH + pick(-12 * 365, 12 * 365) * DAY + pick(0, DAY - 1);
    const alias = `${pick(10, 720)}`;
    let before = strengthAt(from, 'always', 0), began = null, peak = 0;
    for (let t = from + stride; t <= from + 6 * HOUR; t += stride) {
      const value = strengthAt(t, 'always', 0), label = `seed ${seed}, always, at ${t}`;
      assert.ok(value >= 0 && value <= 1, `${label}, strength ${value}`);
      assert.ok(Math.abs(value - before) <= 0.4, `${label}, 15s change ${before} to ${value}`);
      if (value > 0) {
        assert.equal(showerAt(t, 'always', 0)?.heavy, true, label);
        assert.equal(strengthAt(t, `${alias}/${alias}`, 0), value, label);
        if (before === 0) { began = t; peak = 0; }
        peak = Math.max(peak, value);
      } else if (began !== null) {
        assert.ok(t - began >= MINUTE && t - began <= 8 * MINUTE, `${label}, pulse since ${began}`);
        assert.ok(peak >= 0.9, `${label}, pulse peak ${peak}`);
        full++;
        began = null;
      }
      before = value;
    }
    assert.equal(strengthAt(from, `${alias}/${alias}`, 0), strengthAt(from, 'always', 0), `seed ${seed}, at ${from}`);
    const wind = showerAt(from, 'always', 0)?.wind;
    const gustStart = Math.floor(from / (8 * SECOND)) * 8 * SECOND;
    const gust = offset => Math.abs(gustAt(gustStart + offset, wind));
    const label = `seed ${seed}, gust at ${gustStart}, wind ${wind}`;
    assert.ok(gust(0) < 0.001 && gust(8 * SECOND) < 0.001, label);
    assert.ok(gust(0) < gust(SECOND) && gust(SECOND) < gust(2 * SECOND) && gust(2 * SECOND) < gust(4 * SECOND), label);
    assert.ok(gust(4 * SECOND) > gust(6 * SECOND) && gust(6 * SECOND) > gust(7 * SECOND) && gust(7 * SECOND) > gust(8 * SECOND), label);
  }
  assert.ok(full >= 40, `seeds 1–${STORIES}: only ${full} complete heavy spells sampled`);
});

test('long snowfall gets new turns at full hours measured from its own beginning', () => {
  for (let seed = 1; seed <= STORIES; seed++) {
    const pick = randomFor(seed);
    const from = EPOCH + pick(-12 * 365, 12 * 365) * DAY + pick(SECOND, HOUR - 1);
    const began = seed % 2 ? from : naturalIn(Math.floor(from / (120 * MINUTE)) * 120 * MINUTE,
      120 * MINUTE, 90 * MINUTE, '120/90', `seed ${seed}, 120/90`).start;
    const hours = seed % 2 ? pick(1, 18 * 365 * 24) : 1;
    const often = seed % 2 ? (seed % 3 ? 'always' : '30/30') : '120/90';
    const boundary = began + hours * HOUR;
    for (const [at, expected] of [[began, began], [boundary - 1, boundary - HOUR], [boundary, boundary], [boundary + 1, boundary]]) {
      assert.equal(countedSince(at, began, often), expected, `seed ${seed}, ${often}, began ${began}, at ${at}`);
    }
  }
});

test('frequency words preserve the whole-minute limits and reject malformed choices', () => {
  for (const word of unknown) {
    assert.equal(ownTimes(word), null, JSON.stringify(word));
    assert.equal(knowsOften(word), false, JSON.stringify(word));
    assert.equal(isAlways(word), false, JSON.stringify(word));
  }
  for (let seed = 1; seed <= STORIES; seed++) {
    const pick = randomFor(seed);
    const { often, width, length } = choice(seed, pick);
    assert.deepEqual(ownTimes(often), { every: width / MINUTE, lasts: length / MINUTE }, `seed ${seed}, ${often}`);
    assert.equal(oftenFor(ownTimes(often)), often, `seed ${seed}, ${often}`);
  }
});
