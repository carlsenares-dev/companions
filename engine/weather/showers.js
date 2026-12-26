// When it snows, worked out from the clock alone: every page (a desktop has one per monitor) comes to the same showers without
// being told. Time is cut into slots, and numbers made from a slot's own say whether it has a shower, when that begins and how
// long it lasts; it never reaches into the next slot. Besides those there is the one somebody asked for, at `started` (0: never).
// `often` is 'rarely', 'sometimes' or 'often'. All times are the wall clock's, in ms; a shower's start belongs to it, its end doesn't.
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
export function showerAt(now, often, started) {
  if (started > 0 && now >= started && now < started + asked) return { start: started, end: started + asked, kind, wind: windOf(started), ...(isHeavy(started) && { heavy: true }) };
  const slot = slotAt(now);
  if (!snows(slot, often)) return null;
  const start = startOf(slot), end = endOf(slot);
  return now >= start && now < end ? { start, end, kind, wind: windOf(slot), ...(isHeavy(slot) && { heavy: true }) } : null;
}

// How much of a big snowfall there is at `now`, from 0 (none, or an ordinary shower) to 1: it comes and goes within `builds` at either end of it. Where two are on,
// what the stronger one has. (Asked in every frame: it makes nothing.)
export function strengthAt(now, often, started) {
  const slot = slotAt(now);
  return Math.max(started > 0 && isHeavy(started) ? between(now, started, started + asked) : 0, snows(slot, often) && isHeavy(slot) ? between(now, startOf(slot), endOf(slot)) : 0);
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
export function snowsUntil(t, often, started) {
  for (let end = t; ;) {
    const slot = slotAt(end);
    let further = end;
    if (snows(slot, often) && startOf(slot) <= end) further = Math.max(further, endOf(slot));
    if (started > 0 && started <= end) further = Math.max(further, started + asked);
    if (further === end) return end;
    end = further;
  }
}
// When it began to snow, of a time `t` at which it does: showers that overlap or follow at once are one.
export function beganAt(t, often, started) {
  for (let from = t; ;) {
    const slot = slotAt(from), its = snows(slot, often) ? startOf(slot) : Infinity;
    let before = from;
    if (its <= from && endOf(slot) >= from) before = its;
    if (started > 0 && started < before && started + asked >= before) before = started;
    if (before === from) return from;
    from = before;
  }
}
export function nextSnow(t, to, often, started) {
  if (snowsUntil(t, often, started) > t) return t;
  const next = started > t && started < to ? started : to;
  for (let slot = slotAt(t); slot * SLOT < next; slot++) if (snows(slot, often) && startOf(slot) > t) return Math.min(next, startOf(slot));
  return next;
}

// What fell from `from` until `to`: `parts`, the snowy stretches { start, end } within it in order, `seconds` of snow in all, and
// `last`, when the last of them ended (null: none).
export function snowedBetween(from, to, often, started) {
  const parts = [];
  let seconds = 0;
  for (let t = nextSnow(from, to, often, started); t < to; t = nextSnow(t, to, often, started)) {
    const end = Math.min(to, snowsUntil(t, often, started));
    parts.push({ start: t, end });
    seconds += (end - t) / 1000;
    t = end;
  }
  return { seconds, last: parts.at(-1)?.end ?? null, parts };
}
