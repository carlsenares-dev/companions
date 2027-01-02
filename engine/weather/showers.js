// When it snows, worked out from the clock alone: every page (a desktop has one per monitor) comes to the same showers without
// being told. Time is cut into slots, and numbers made from a slot's own say whether it has a shower, when that begins and how
// long it lasts; it never reaches into the next slot. Besides those there is the one somebody asked for, at `started` (0: never).
// `often` is one of the words in weather-options.js: 'rarely', 'sometimes' or 'often', by chance; own times, whose slots are as long as from one to the next, each with a shower as long as was chosen, somewhere in it; or
// 'always': it goes on from `started`, however long ago that was (0: since ever), and has no end. By any other word, 'never' too, there is only the one that was asked for. All times are the wall clock's, in ms; a shower's start belongs to it, its end doesn't.
// A stop at `ended` (0: never) takes away every shower that began at or before it; by own times all of that slot, also a shower that was still to come in it. (Of 'always' that is all of it, until `started` is later.)
//
// Now and then one is a big snowfall (`heavy`): more comes down, faster, with gusts of wind. What lies there gets as high as after any other, only sooner. One that goes on for longer than any by chance has them now and then for a while, at
// the times of those in the slots by chance.
//
// None of this goes through a long time step by step, whatever is asked: an asked one can join two others, so four turns at most find where it begins or ends, and own times are found in their slot or the next. Only by chance it can take as many turns as there are slots without a shower.
import { clamp, hash } from '../core.js';
import { isAlways, ownTimes } from '../weather-options.js';
import { SNOW_TIMES } from './snow-times.js';

const MINUTE = 60000, { id: kind, showers: { slot: SLOT, latest, shortest, longest, share, asked, wind: gust, heavy, builds, gusts, anew }, melting: { replay } } = SNOW_TIMES;

const number = (of, which) => hash(of, 77, which);
const startOf = slot => slot * SLOT + Math.floor(number(slot, 1) * latest);
const endOf = slot => startOf(slot) + Math.floor(shortest + number(slot, 2) * (longest - shortest));
const windOf = of => (number(of, 3) * 2 - 1) * gust;
const isHeavy = of => number(of, 4) < heavy;

// How it goes by such a word: how long a `slot` is, whether that has a shower (`snows`; null: none ever has), and from when to when. `chance`: one of the three. `lasts`: how long each of the own times is.
function goesBy(often) {
  if (isAlways(often)) return { always: true, slot: SLOT, snows: null };
  const own = ownTimes(often);
  if (!own) return { chance: true, slot: SLOT, snows: share[often] ? n => number(n, 0) < share[often] : null, startOf, endOf };
  const slot = own.every * MINUTE, lasts = own.lasts * MINUTE, begins = n => n * slot + Math.floor(number(n, 1) * (slot - lasts));
  return { slot, lasts, snows: () => true, startOf: begins, endOf: n => begins(n) + lasts };
}
let word = null, its = goesBy(word);                       // (the last one asked for: nearly always it is the same again, and in every frame)
const waysOf = often => { if (often !== word) { its = goesBy(often); word = often; } return its; };
const slotAt = ({ slot }, t) => Math.floor(t / slot);
// Whether that slot has one that no stop took away.
const has = (way, n, ended) => way.snows !== null && way.snows(n) && (!ended || (way.lasts ? n > slotAt(way, ended) : way.startOf(n) > ended));
// Where it snows always: since when, at `t`, or null when it doesn't then. (One that begins later than now, since the clock was set back, is no reason not to snow until then, but where it was stopped before.)
const always = (way, t, started, ended) => (!way.always || (ended && (started <= ended || t < started)) ? null : t < started ? 0 : started);

const shower = (start, end, of, big) => ({ start, end, kind, wind: windOf(of), ...(big && { heavy: true }) });
// The shower that is on at `now`, or null: { start, end, kind, wind }, and `heavy: true` for a big one, or while one that goes on for long is big. Where two are, the one asked for. (Always: `end` is Infinity.)
export function showerAt(now, often, started, ended = 0) {
  const way = waysOf(often), slot = slotAt(way, now), since = always(way, now, started, ended);
  if (since !== null) return shower(since, Infinity, since, bigAt(now, since, Infinity) > 0);
  if (started > ended && now >= started && now < started + asked) return shower(started, started + asked, started, isHeavy(started));
  if (!has(way, slot, ended)) return null;
  const start = way.startOf(slot), end = way.endOf(slot);
  return now >= start && now < end ? shower(start, end, slot, isLong(way) ? bigAt(now, start, end) > 0 : isHeavy(slot)) : null;
}

// How much of a big snowfall there is at `now`, from 0 (none, or an ordinary shower) to 1: it comes and goes within `builds` at either end of it. Where two are on,
// what the stronger one has. (Asked in every frame: it makes nothing.)
export function strengthAt(now, often, started, ended = 0) {
  const way = waysOf(often), slot = slotAt(way, now), since = always(way, now, started, ended);
  if (since !== null) return bigAt(now, since, Infinity);
  const own = !has(way, slot, ended) ? 0 : isLong(way) ? bigAt(now, way.startOf(slot), way.endOf(slot)) : isHeavy(slot) ? between(now, way.startOf(slot), way.endOf(slot)) : 0;
  return Math.max(started > ended && isHeavy(started) ? between(now, started, started + asked) : 0, own);
}
const between = (now, start, end) => clamp(Math.min(now - start, end - now) / builds, 0, 1);
const isLong = ({ lasts }) => lasts > longest;
// Whether it goes on by that word for longer than any shower by chance: always, or by own times as long as that.
export const snowsLong = often => { const way = waysOf(often); return !!way.always || isLong(way); };
// In one that goes on for long, from `start` to `end`.
function bigAt(now, start, end) {
  const n = Math.floor(now / SLOT);
  return isHeavy(n) ? between(now, Math.max(start, startOf(n)), Math.min(end, endOf(n))) : 0;
}

// Its gusts, one every so often: how far aside they blow at `now`, on top of a wind of its own, per unit fallen. Each swells and drops again, and one is stronger than another.
export function gustAt(now, wind) {
  const n = Math.floor(now / gusts.every), [least, most] = gusts.strong;
  return (wind < 0 ? -1 : 1) * (gusts.most - Math.abs(wind)) * (least + (most - least) * number(n, 5)) * Math.sin(Math.PI * (now / gusts.every - n)) ** 2;
}

// Since when it is counted what there is only so often in a snowfall (fights, a snowman, a first snowball), at `now`, in the one that began at `began`: since then, or, in one that goes on for long, since the last full `anew` of it.
export function countedSince(now, began, often) {
  return waysOf(often).chance ? began : began + Math.max(0, Math.floor((now - began) / anew)) * anew;
}

// The two steps from one change to the next, for going through a stretch of time without making anything: until when it
// goes on snowing at `t` (showers that overlap or follow at once are one; `t` itself when it is dry; always: Infinity), and the first moment from `t`
// on at which it snows (`to` when there is none before that).
export function snowsUntil(t, often, started, ended = 0) {
  const way = waysOf(often);
  if (always(way, t, started, ended) !== null) return Infinity;
  for (let end = t; ;) {
    const slot = slotAt(way, end);
    let further = end;
    if (has(way, slot, ended) && way.startOf(slot) <= end) further = Math.max(further, way.endOf(slot));
    if (started > ended && started <= end) further = Math.max(further, started + asked);
    if (further === end) return end;
    end = further;
  }
}
// When it began to snow, of a time `t` at which it does: showers that overlap or follow at once are one.
export function beganAt(t, often, started, ended = 0) {
  const way = waysOf(often), since = always(way, t, started, ended);
  if (since !== null) return since;
  for (let from = t; ;) {
    const slot = slotAt(way, from), its = has(way, slot, ended) ? way.startOf(slot) : Infinity;
    let before = from;
    if (its <= from && way.endOf(slot) >= from) before = its;
    if (started > ended && started < before && started + asked >= before) before = started;
    if (before === from) return from;
    from = before;
  }
}
export function nextSnow(t, to, often, started, ended = 0) {
  if (snowsUntil(t, often, started, ended) > t) return t;
  const way = waysOf(often), after = ended ? Math.max(t, ended) : t, next = started > ended && started > t && started < to ? started : to;
  if (way.snows !== null) for (let slot = slotAt(way, after); slot * way.slot < next; slot++) if (has(way, slot, ended) && way.startOf(slot) > t) return Math.min(next, way.startOf(slot));
  return next;
}

// What fell from `from` until `to`: `parts`, the snowy stretches { start, end } within it in order, `seconds` of snow in all, and
// `last`, when the last of them ended (null: none). But for the showers by chance `parts` are only those of the last hour (`replay`), however long that is; what is before it is counted.
export function snowedBetween(from, to, often, started, ended = 0) {
  const parts = [], since = waysOf(often).chance ? from : Math.max(from, to - replay), before = since > from ? countedBetween(from, since, often, started, ended) : null;
  let seconds = (before?.ms ?? 0) / 1000;
  for (let t = nextSnow(since, to, often, started, ended); t < to; t = nextSnow(t, to, often, started, ended)) {
    const end = Math.min(to, snowsUntil(t, often, started, ended));
    parts.push({ start: t, end });
    seconds += (end - t) / 1000;
    t = end;
  }
  return { seconds, last: parts.at(-1)?.end ?? before?.last ?? null, parts };
}
// The same without going through it, always or by own times: { ms, last }.
function countedBetween(from, to, often, started, ended) {
  const way = waysOf(often), isAsked = started > ended;
  if (way.always) { const ms = ended && !isAsked ? 0 : Math.max(0, to - (ended ? Math.max(from, started) : from)); return { ms, last: ms ? to : null }; }
  // (`free`: from then on no stop has taken any.) `until`: how much came by itself until then, counted from the clock's zero: `lasts` in every whole slot, and what there was in the last one.
  const { slot, lasts } = way, free = ended ? Math.max(from, (slotAt(way, ended) + 1) * slot) : from;
  const until = t => { const at = Math.max(t, free), n = slotAt(way, at); return n * lasts + clamp(at - way.startOf(n), 0, lasts); };
  const [a, b] = isAsked ? [clamp(started, from, to), clamp(started + asked, from, to)] : [to, to], n = slotAt(way, to), own = way.startOf(n) < to ? Math.min(to, way.endOf(n)) : way.endOf(n - 1);
  const last = Math.max(own > free ? own : from, b > a ? b : from);
  return { ms: until(to) - until(from) + b - a - (until(b) - until(a)), last: last > from ? last : null };
}

// Whether there is snow to stop, and when that answer can change (null: not by itself). A menu can know what may lie even without a field to look at.
export function snowToStop({ kind, often, started, ended }, now) {
  if (kind !== SNOW_TIMES.id) return { canStop: false, changesAt: null };
  const { lies, melts } = SNOW_TIMES.melting, lasts = lies + melts, way = waysOf(often);
  const until = snowsUntil(now, often, started, ended), when = t => (t < Infinity ? t : null);
  if (until > now) return { canStop: true, changesAt: when(until + lasts) };
  const { last } = snowedBetween(now - lasts, now, often, started, ended);
  if (last !== null) return { canStop: true, changesAt: last + lasts };
  // The slot after next is enough to see through the next slot even when it is dry.
  const to = way.always ? Infinity : (slotAt(way, now) + 2) * way.slot;
  return { canStop: false, changesAt: when(nextSnow(now, to, often, started, ended)) };
}
