// When it snows, worked out from the clock alone: every page (a desktop has one per monitor) comes to the same showers without
// being told. Time is cut into slots, and numbers made from a slot's own say whether it has a shower, when that begins and how
// long it lasts; it never reaches into the next slot. Besides those there is the one somebody asked for, at `started` (0: never).
// `often` is 'rarely', 'sometimes' or 'often'. All times are the wall clock's, in ms; a shower's start belongs to it, its end doesn't.
// A stop at `ended` (0: never) takes away every shower that began at or before it.
//
// Now and then one is a big snowfall (`heavy`): more comes down, faster, with gusts of wind. What lies there gets as high as after any other, only sooner.
import { clamp, hash } from '../core.js';
import { SNOW_WEATHER } from './snow.js';

const { id: kind, showers: { slot: SLOT, latest, shortest, longest, share, asked, wind: gust, heavy, builds, gusts } } = SNOW_WEATHER;

const number = (of, which) => hash(of, 77, which);
const slotAt = t => Math.floor(t / SLOT);
const snows = (slot, often) => number(slot, 0) < share[often];
const startOf = slot => slot * SLOT + Math.floor(number(slot, 1) * latest);
const endOf = slot => startOf(slot) + Math.floor(shortest + number(slot, 2) * (longest - shortest));
const windOf = of => (number(of, 3) * 2 - 1) * gust;
const isHeavy = of => number(of, 4) < heavy;

// The shower that is on at `now`, or null: { start, end, kind, wind }, and `heavy: true` for a big one. Where two are, the one asked for.
export function showerAt(now, often, started, ended = 0) {
  if (started > ended && now >= started && now < started + asked) return { start: started, end: started + asked, kind, wind: windOf(started), ...(isHeavy(started) && { heavy: true }) };
  const slot = slotAt(now);
  if (!snows(slot, often)) return null;
  const start = startOf(slot), end = endOf(slot);
  return (!ended || start > ended) && now >= start && now < end ? { start, end, kind, wind: windOf(slot), ...(isHeavy(slot) && { heavy: true }) } : null;
}

// How much of a big snowfall there is at `now`, from 0 (none, or an ordinary shower) to 1: it comes and goes within `builds` at either end of it. Where two are on,
// what the stronger one has. (Asked in every frame: it makes nothing.)
export function strengthAt(now, often, started, ended = 0) {
  const slot = slotAt(now);
  return Math.max(started > ended && isHeavy(started) ? between(now, started, started + asked) : 0, snows(slot, often) && isHeavy(slot) && (!ended || startOf(slot) > ended) ? between(now, startOf(slot), endOf(slot)) : 0);
}
const between = (now, start, end) => clamp(Math.min(now - start, end - now) / builds, 0, 1);

// Its gusts, one every so often: how far aside they blow at `now`, on top of a wind of its own, per unit fallen. Each swells and drops again, and one is stronger than another.
export function gustAt(now, wind) {
  const n = Math.floor(now / gusts.every), [least, most] = gusts.strong;
  return (wind < 0 ? -1 : 1) * (gusts.most - Math.abs(wind)) * (least + (most - least) * number(n, 5)) * Math.sin(Math.PI * (now / gusts.every - n)) ** 2;
}

// The two steps from one change to the next, for going through a stretch of time without making anything: until when it
// goes on snowing at `t` (showers that overlap or follow at once are one; `t` itself when it is dry), and the first moment from `t`
// on at which it snows (`to` when there is none before that).
export function snowsUntil(t, often, started, ended = 0) {
  for (let end = t; ;) {
    const slot = slotAt(end);
    let further = end;
    if (snows(slot, often) && startOf(slot) <= end && (!ended || startOf(slot) > ended)) further = Math.max(further, endOf(slot));
    if (started > ended && started <= end) further = Math.max(further, started + asked);
    if (further === end) return end;
    end = further;
  }
}
// When it began to snow, of a time `t` at which it does: showers that overlap or follow at once are one.
export function beganAt(t, often, started, ended = 0) {
  for (let from = t; ;) {
    const slot = slotAt(from), its = snows(slot, often) ? startOf(slot) : Infinity;
    let before = from;
    if (its <= from && endOf(slot) >= from && (!ended || its > ended)) before = its;
    if (started > ended && started < before && started + asked >= before) before = started;
    if (before === from) return from;
    from = before;
  }
}
export function nextSnow(t, to, often, started, ended = 0) {
  if (snowsUntil(t, often, started, ended) > t) return t;
  const after = ended ? Math.max(t, ended) : t, next = started > ended && started > t && started < to ? started : to;
  for (let slot = slotAt(after); slot * SLOT < next; slot++) if (snows(slot, often) && startOf(slot) > after) return Math.min(next, startOf(slot));
  return next;
}

// What fell from `from` until `to`: `parts`, the snowy stretches { start, end } within it in order, `seconds` of snow in all, and
// `last`, when the last of them ended (null: none).
export function snowedBetween(from, to, often, started, ended = 0) {
  const parts = [];
  let seconds = 0;
  for (let t = nextSnow(from, to, often, started, ended); t < to; t = nextSnow(t, to, often, started, ended)) {
    const end = Math.min(to, snowsUntil(t, often, started, ended));
    parts.push({ start: t, end });
    seconds += (end - t) / 1000;
    t = end;
  }
  return { seconds, last: parts.at(-1)?.end ?? null, parts };
}

// Whether there is snow to stop, and when that answer can change. A menu can know what may lie even without a field to look at.
export function snowToStop({ kind, often, started, ended }, now) {
  if (kind !== SNOW_WEATHER.id) return { canStop: false, changesAt: null };
  const { lies, melts } = SNOW_WEATHER.melting, lasts = lies + melts;
  const until = snowsUntil(now, often, started, ended);
  if (until > now) return { canStop: true, changesAt: until + lasts };
  const { last } = snowedBetween(now - lasts, now, often, started, ended);
  if (last !== null) return { canStop: true, changesAt: last + lasts };
  // The slot after next is enough to see through the next slot even when it is dry.
  const to = (slotAt(now) + 2) * SLOT;
  return { canStop: false, changesAt: nextSnow(now, to, often, started, ended) };
}
