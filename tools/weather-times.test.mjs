// Snow without a break and at one's own times (engine/weather-options.js, engine/weather/showers.js): the words for it, the showers they make against looking at every one of them, that nothing of it takes long over years,
// and that the three words for snow by chance have the showers they always had.   node --test tools/weather-times.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { ALWAYS, COUNTED, OWN_TIMES, WEATHER_OFTEN, beginsSnow, helpingsOf, isAlways, knowsOften, oftenFor, oneMore, ownTimes, snowsAlways } from '../engine/weather-options.js';
import { beganAt, countedSince, nextSnow, showerAt, snowedBetween, snowsUntil, snowToStop, strengthAt } from '../engine/weather/showers.js';
import { SNOW_TIMES } from '../engine/weather/snow-times.js';

const SECOND = 1000, MINUTE = 60 * SECOND, HOUR = 60 * MINUTE, DAY = 24 * HOUR, NOON = Date.UTC(2026, 11, 22, 12), { asked, builds } = SNOW_TIMES.showers;
let last = 1;
const chance = () => (last = last * 48271 % 2147483647) / 2147483647, some = (from, to) => Math.floor(from + chance() * (to - from));
// Own times of every kind: the shortest and the longest there are, nearly without a break, and some between.
const TIMES = ['10/1', '10/5', '10/9', '30/5', '30/29', '45/20', '97/13', '180/7', '180/8', '720/1', '720/600', '720/719'];

test('the words for own times: whole minutes within the limits, and nothing else', () => {
  assert.deepEqual(ownTimes('30/5'), { every: 30, lasts: 5 });
  assert.deepEqual([ownTimes('10/1'), ownTimes('10/10'), ownTimes('720/720')], [{ every: 10, lasts: 1 }, { every: 10, lasts: 10 }, { every: 720, lasts: 720 }]);
  const none = ['9/5', '721/5', '30/0', '30/31', '030/5', '30/05', '30/5 ', ' 30/5', '30/5\n', '30/5/1', '30', '30/', '/5', '-30/5', '30/-5', '30.5/5', '30/5.5', '3e1/5', '', 'always', 'often', null, undefined, 30, {}, ['30/5']];
  for (const word of none) { assert.equal(ownTimes(word), null, String(word)); if (!['always', 'often'].includes(word)) assert.equal(knowsOften(word), false, String(word)); }
  for (const word of [...WEATHER_OFTEN, ALWAYS, ...TIMES, '30/30']) assert.equal(knowsOften(word), true, word);
  for (const word of TIMES) assert.equal(oftenFor(ownTimes(word)), word, 'there and back');
  for (const its of [{ every: 9, lasts: 5 }, { every: 721, lasts: 5 }, { every: 30, lasts: 0 }, { every: 30, lasts: 31 }, { every: 30.5, lasts: 5 }, { every: '30', lasts: 5 }, { every: NaN, lasts: 5 }, {}]) assert.equal(oftenFor(its), null, JSON.stringify(its));
  assert.deepEqual(OWN_TIMES, { every: [10, 720], lasts: [1, 720] });
  assert.deepEqual([ALWAYS, '30/30', '30/29', 'often', 'blizzard', undefined].map(isAlways), [true, true, false, false, false, false]);
});

test('by chance it snows as it always did: 5000 slots, each shower with its beginning, its length, its wind and whether it is a big one', () => {
  const SLOT = 20 * MINUTE, FIRST = 1_500_000;
  const WERE = { rarely: [263, 'fbd721b9c4416968', [23, 112413, 269706, '0.067237', false]], sometimes: [839, '12d3dae07eb39806', [3, 599631, 369240, '-0.148831', true]], often: [1679, '3fd9ca24adcecdf7', [1, 71254, 386904, '-0.025561', false]] };
  for (const [often, [count, sum, first]] of Object.entries(WERE)) {
    const all = [];
    for (let slot = FIRST; slot < FIRST + 5000; slot++) {
      const start = nextSnow(slot * SLOT, (slot + 1) * SLOT, often, 0);
      if (start < (slot + 1) * SLOT) { const { end, wind, heavy = false } = showerAt(start, often, 0); all.push([slot - FIRST, start - slot * SLOT, end - start, wind.toFixed(6), heavy]); }
    }
    assert.deepEqual([all.length, all[0]], [count, first], often);
    assert.equal(createHash('sha256').update(JSON.stringify(all)).digest('hex').slice(0, 16), sum, often);
  }
});

test('own times: one shower in every stretch, all of it in there, exactly as long as chosen, and not each time at the same moment of it', () => {
  for (const often of TIMES) {
    const { every, lasts } = ownTimes(often), slot = every * MINUTE, first = Math.floor(NOON / slot), into = new Set();
    for (let n = first; n < first + 300; n++) {
      const start = nextSnow(n * slot, (n + 1) * slot, often, 0), shower = showerAt(start, often, 0);
      assert.ok(start >= n * slot && start + lasts * MINUTE <= (n + 1) * slot, `${often}: from ${start - n * slot}`);
      assert.deepEqual([shower.start, shower.end, shower.kind, Math.abs(shower.wind) <= 0.2], [start, start + lasts * MINUTE, 'snow', true]);
      assert.deepEqual([showerAt(start - 1, often, 0), showerAt(shower.end, often, 0)], [null, null], 'dry before and after it');
      assert.equal(snowsUntil(start, often, 0), shower.end);
      assert.equal(beganAt(shower.end - 1, often, 0), start);
      into.add(Math.floor((start - n * slot) / (slot - lasts * MINUTE) * 5));
    }
    assert.equal(into.size, 5, `${often}: they begin anywhere in it`);
  }
});

// Every shower there is from `from` to `to`, and the one that was asked for, as stretches of snow: what all the rest is compared with.
function spansOf(from, to, often, started, ended) {
  const { every, lasts } = ownTimes(often), slot = every * MINUTE, all = started > ended ? [{ start: started, end: started + asked }] : [], spans = [];
  for (let n = Math.floor((from - 30 * MINUTE) / slot) - 1; n <= Math.floor((to + 20 * MINUTE) / slot) + 1; n++) { const start = nextSnow(n * slot, (n + 1) * slot, often, 0); if (!ended || n > Math.floor(ended / slot)) all.push({ start, end: start + lasts * MINUTE }); }
  for (const { start, end } of all.sort((a, b) => a.start - b.start)) { const before = spans.at(-1); if (before && before.end >= start) before.end = Math.max(before.end, end); else spans.push({ start, end }); }
  return spans;
}
test('own times: every answer is what looking at each shower gives, with one asked for before, in or after them, and a stop anywhere', () => {
  let long = 0, joined = 0;
  for (const often of TIMES) for (let i = 0; i < 400; i++) {
    const { every } = ownTimes(often), from = NOON + some(0, 40 * DAY), to = from + some(1, [MINUTE, HOUR, 5 * HOUR, 4 * DAY][i % 4]);
    const started = i % 3 ? some(from - 20 * MINUTE, to + 10 * MINUTE) : 0, ended = i % 5 < 2 ? some(from - every * MINUTE, to) : 0;
    const spans = spansOf(from, to, often, started, ended), why = `${often} from ${from} to ${to}, asked for at ${started}, stopped at ${ended}`;
    for (const t of [from, to, some(from, to), ...spans.slice(0, 3).flatMap(({ start, end }) => [start - 1, start, end - 1, end])]) {
      const on = spans.find(({ start, end }) => t >= start && t < end);
      assert.equal(showerAt(t, often, started, ended) !== null, !!on, why);
      assert.equal(snowsUntil(t, often, started, ended), on ? on.end : t, why);
      if (on) assert.equal(beganAt(t, often, started, ended), on.start, why);
      if (t >= from && t <= to) assert.equal(nextSnow(t, to, often, started, ended), on ? t : Math.min(to, spans.find(({ start }) => start > t)?.start ?? to), why);
    }
    const fell = spans.map(({ start, end }) => ({ start: Math.max(from, start), end: Math.min(to, end) })).filter(({ start, end }) => end > start), its = snowedBetween(from, to, often, started, ended);
    assert.ok(Math.abs(its.seconds - fell.reduce((sum, { start, end }) => sum + (end - start) / SECOND, 0)) < 1e-6, why);
    assert.equal(its.last, fell.at(-1)?.end ?? null, why);
    // (The parts are those of the last hour.)
    const hour = to - HOUR;
    assert.deepEqual(its.parts, fell.filter(({ end }) => end > hour).map(({ start, end }) => ({ start: Math.max(start, hour), end })), why);
    long += to - from > HOUR && fell.length > 3; joined += fell.some(({ start, end }) => started >= start && started < end && end - start > asked);
  }
  assert.ok(long > 200 && joined > 100, `${long} over a long time, ${joined} joined with one asked for`);
});

test('always: no beginning but the one it was given, no end, and a stop holds until it is given a later one', () => {
  for (const often of [ALWAYS, '10/10', '720/720']) {
    for (const t of [NOON, NOON + 1, NOON + 1000 * DAY]) {
      assert.deepEqual([showerAt(t, often, 0).start, showerAt(t, often, 0).end, snowsUntil(t, often, 0), beganAt(t, often, 0), nextSnow(t, Infinity, often, 0)], [0, Infinity, Infinity, 0, t], often);
      assert.deepEqual([showerAt(t, often, NOON).start, snowsUntil(t, often, NOON), beganAt(t, often, NOON)], [NOON, Infinity, NOON]);
      assert.deepEqual([showerAt(t, often, NOON, NOON - 1)?.start, beganAt(t, often, NOON, NOON - 1)], [NOON, NOON]);
      // Stopped: none, before or after it, however late it is.
      for (const [started, ended] of [[NOON, NOON], [0, NOON - DAY], [NOON - DAY, NOON - 1]]) {
        assert.deepEqual([showerAt(t, often, started, ended), strengthAt(t, often, started, ended), snowsUntil(t, often, started, ended), nextSnow(t, Infinity, often, started, ended)], [null, 0, t, Infinity]);
        assert.deepEqual(snowedBetween(t - 10 * DAY, t, often, started, ended), { seconds: 0, last: null, parts: [] });
      }
    }
    // The clock was set back: it snows all the same, but where it was stopped before that beginning.
    assert.deepEqual([showerAt(NOON - DAY, often, NOON).start, snowsUntil(NOON - DAY, often, NOON)], [0, Infinity]);
    assert.deepEqual([showerAt(NOON - 1, often, NOON, NOON - DAY), nextSnow(NOON - 1, NOON + DAY, often, NOON, NOON - DAY)], [null, NOON]);
    assert.deepEqual(snowedBetween(NOON - DAY, NOON + 30 * DAY, often, NOON, NOON - DAY), { seconds: 30 * DAY / SECOND, last: NOON + 30 * DAY, parts: [{ start: NOON + 30 * DAY - HOUR, end: NOON + 30 * DAY }] });
    assert.deepEqual(snowedBetween(NOON - 10 * MINUTE, NOON, often, NOON - 2 * MINUTE, NOON - 3 * MINUTE), { seconds: 120, last: NOON, parts: [{ start: NOON - 2 * MINUTE, end: NOON }] });
    assert.deepEqual(snowToStop({ kind: 'snow', often, started: NOON, ended: 0 }, NOON + DAY), { canStop: true, changesAt: null });
    assert.deepEqual(snowToStop({ kind: 'snow', often, started: NOON, ended: NOON + 5 }, NOON + DAY), { canStop: false, changesAt: null });
  }
});

test('what the menu asks of own times: whether there is snow to stop, and when that changes', () => {
  const often = '180/7', start = nextSnow(NOON, NOON + DAY, often, 0), end = start + 7 * MINUTE, gone = end + 55 * MINUTE, its = { kind: 'snow', often, started: 0, ended: 0 };
  assert.deepEqual(snowToStop(its, start - 1), start - NOON > HOUR ? { canStop: false, changesAt: start } : snowToStop(its, start - 1));
  assert.deepEqual([snowToStop(its, start), snowToStop(its, end)], [{ canStop: true, changesAt: gone }, { canStop: true, changesAt: gone }]);
  // Stopped, the rest of that stretch is dry, and the next one has its own.
  const next = nextSnow(end, end + DAY, often, 0), stopped = { ...its, ended: start + MINUTE };
  assert.deepEqual(snowToStop(stopped, start + 2 * MINUTE), { canStop: false, changesAt: next });
  assert.ok(next > end && next < end + 6 * HOUR && showerAt(next, often, 0, start + MINUTE));
});

test('own times: a stop takes all of the stretch it falls in, also when its shower was still to come, and nothing of the next one', () => {
  for (const often of TIMES) {
    const { every, lasts } = ownTimes(often), slot = every * MINUTE, first = Math.floor(NOON / slot);
    for (let n = first; n < first + 50; n++) {
      const start = nextSnow(n * slot, (n + 1) * slot, often, 0), next = nextSnow((n + 1) * slot, (n + 2) * slot, often, 0), end = start + lasts * MINUTE;
      for (const ended of [n * slot, start - 1, start, end - 1, end, (n + 1) * slot - 1]) if (ended >= n * slot && ended < (n + 1) * slot) {
        const why = `${often}: stopped ${ended - start} ms after the shower began`;
        for (const t of [ended, start, end - 1]) assert.deepEqual([showerAt(t, often, 0, ended), strengthAt(t, often, 0, ended), snowsUntil(t, often, 0, ended)], [null, 0, t], why);
        assert.deepEqual([nextSnow(ended, Infinity, often, 0, ended), showerAt(next, often, 0, ended).start], [next, next], why);
        assert.deepEqual(snowToStop({ kind: 'snow', often, started: 0, ended }, ended), { canStop: false, changesAt: next }, why);
        assert.deepEqual(snowedBetween(n * slot - 5 * DAY, next, often, 0, ended), { seconds: 0, last: null, parts: [] }, why);
      }
      // One that was asked for after that comes all the same.
      if (start > n * slot + 1) assert.ok(snowsUntil(start, often, start, n * slot + 1) >= start + asked, often);
    }
  }
});

test('over years, and with the shortest times there are, each answer takes no time at all', () => {
  const from = performance.now(), far = NOON + 3000 * DAY;
  for (const often of [ALWAYS, ...TIMES]) for (const [started, ended] of [[0, 0], [NOON, 0], [NOON, NOON - 1], [NOON, NOON + DAY], [far - MINUTE, 0]]) for (let i = 0; i < 20; i++) {
    const t = far + i * 37 * SECOND;
    showerAt(t, often, started, ended); strengthAt(t, often, started, ended); beganAt(t, often, started, ended); snowsUntil(t, often, started, ended); nextSnow(t, Infinity, often, started, ended); snowToStop({ kind: 'snow', often, started, ended }, t);
    const { parts, seconds } = snowedBetween(NOON - 3000 * DAY, t, often, started, ended);
    assert.ok(parts.length <= 9 && seconds <= 6001 * DAY / SECOND, `${often}: ${parts.length}`);
  }
  assert.ok(performance.now() - from < 2000, `${performance.now() - from} ms`);
});

test('big snowfalls: a short one of own times is one as a whole, one in six; in what goes on for longer there is one now and then, for some minutes, and it comes and goes slowly', () => {
  const heavy = often => { const { every } = ownTimes(often), slot = every * MINUTE, all = Array.from({ length: 3000 }, (_, i) => { const n = Math.floor(NOON / slot) + i, start = nextSnow(n * slot, (n + 1) * slot, often, 0); return showerAt(start, often, 0); }); return all.filter(shower => shower.heavy); };
  const all = heavy('30/5');
  assert.ok(Math.abs(all.length / 3000 - 1 / 6) < 0.02, `${all.length} of 3000`);
  for (const { start, end } of all.slice(0, 50)) assert.deepEqual([start, start + builds / 2, start + builds, end - builds, end - builds / 4].map(t => strengthAt(t, '30/5', 0)), [0, 0.5, 1, 1, 0.25]);
  for (const often of [ALWAYS, '720/700', '40/20']) {
    const runs = [];
    let before = 0, big = 0;
    for (let t = NOON; t < NOON + 20 * DAY; t += 5 * SECOND) {
      const now = strengthAt(t, often, NOON), falls = showerAt(t, often, NOON);
      assert.ok(Math.abs(now - before) <= 5 * SECOND / builds + 1e-9, `${often}: from ${before} to ${now} within five seconds`);
      assert.ok(falls || !now, 'only while it snows');
      if (falls && t > NOON + asked) assert.equal(!!falls.heavy, now > 0);
      if (now && !before) runs.push({ from: t }); if (now) { runs.at(-1).to = t; big++; }
      before = now;
    }
    assert.ok(runs.length > 60 && runs.every(({ from, to }) => to - from <= 7 * MINUTE), `${often}: ${runs.length}`);
    if (often === ALWAYS) assert.ok(runs.length < 20 * 24 && Math.abs(big / (20 * DAY / 5 / SECOND) - 0.045) < 0.015, `${big} looks of them`);
  }
  // It has just been chosen in the middle of one: that comes slowly, too.
  let t = NOON; while (strengthAt(t, ALWAYS, 0) < 1) t += MINUTE;
  assert.deepEqual([strengthAt(t, ALWAYS, t), strengthAt(t + builds / 2, ALWAYS, t) <= 0.5], [0, true]);
});

test('what there is only so often in a snowfall there is again every hour of one that goes on, at the same moment for whoever asks; by chance and in short ones only in the next one', () => {
  for (const often of [...WEATHER_OFTEN, 'never']) for (const into of [0, 5 * MINUTE, 3 * HOUR]) assert.equal(countedSince(NOON + 10 * MINUTE + into, NOON + 10 * MINUTE, often), NOON + 10 * MINUTE);
  for (const often of [ALWAYS, '720/600']) for (const began of [NOON, NOON + MINUTE, NOON + 29.5 * MINUTE, NOON + 31 * MINUTE, NOON + 59 * MINUTE]) {
    const turns = new Set();
    for (let t = began; t < began + 9 * HOUR; t += MINUTE) turns.add(countedSince(t, began, often));
    assert.deepEqual([...turns], Array.from({ length: 9 }, (_, i) => began + i * HOUR), 'the first hour is as long as any');
  }
  for (let t = NOON; t < NOON + DAY; t += 7 * MINUTE) if (showerAt(t, '30/9', 0)) assert.equal(countedSince(t, beganAt(t, '30/9', 0), '30/9'), beganAt(t, '30/9', 0));
});

test('More snow, where it snows always: for the run there is, however long that has gone on, up to the highest number there is', () => {
  const now = NOON + 9 * DAY, its = { often: ALWAYS, started: NOON, ended: 0, more: 4 };
  assert.deepEqual(oneMore(its, now), { more: `${NOON}:5` });
  assert.equal(helpingsOf(oneMore(its, now).more, NOON), 5);
  assert.deepEqual(oneMore({ ...its, more: COUNTED }, now), { more: `${NOON}:${COUNTED}` });
  // Nobody has said since when: from then on it is known, and as much lies there on a page that begins later. Stopped, it begins with that.
  assert.deepEqual(oneMore({ ...its, started: 0, more: 0 }, now), { started: now - HOUR, more: `${now - HOUR}:1` });
  assert.deepEqual(oneMore({ ...its, ended: NOON + DAY }, now), { started: now, more: `${now}:1` });
  // With own times, as ever: for the one that was asked for as long as that goes on, else for a new one.
  assert.deepEqual(oneMore({ ...its, often: '30/5' }, NOON + MINUTE), { more: `${NOON}:5` });
  assert.deepEqual(oneMore({ ...its, often: '30/5' }, now), { started: now, more: `${now}:1` });
});

test('what a choice begins: snow that was off, and snow without a break where there is none yet', () => {
  const now = { kind: 'snow', often: 'often', started: NOON, ended: 0 }, begins = (change, next) => beginsSnow({ ...now, ...change }, next);
  assert.deepEqual([begins({ kind: 'off' }, { kind: 'snow' }), begins({ kind: 'off' }, { often: ALWAYS }), begins({ kind: 'off' }, { kind: 'rain' })], [true, false, false]);
  assert.deepEqual([{ often: 'rarely' }, { often: '30/5' }, { often: ALWAYS }, { kind: 'snow', often: '30/30' }, { kind: 'off', often: ALWAYS }, { piles: 'fast' }].map(next => begins({}, next)), [false, false, true, true, false, false]);
  assert.deepEqual([begins({ often: ALWAYS }, { often: ALWAYS }), begins({ often: ALWAYS }, { often: '30/30' }), begins({ often: ALWAYS, ended: NOON }, { often: ALWAYS })], [false, false, true]);
  assert.deepEqual([snowsAlways({ often: ALWAYS, started: 0 }), snowsAlways({ often: ALWAYS, started: 5, ended: 5 }), snowsAlways({ often: ALWAYS, started: 6, ended: 5 }), snowsAlways({ often: 'often', started: 6 })], [true, false, true, false]);
});
