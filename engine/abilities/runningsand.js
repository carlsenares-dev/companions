// The sand in the hourglass runs, whatever it is doing ("always" in its moves): grain by grain it goes out of the upper glass, through
// the neck and onto the heap below. Both heaps together are always the same twenty-six grains, and once the glass is turned over, what
// was below is above. The last few take their time.
//
// While it only stands there, the glint in the thread is its drawing's own ("cycle" in its design), so a host knows when its next step
// comes, and what this lays over it changes only when a grain goes.
//
// How much is where is kept here, not in its pose, so it lasts from one move to the next. And this is how it is turned over, for its
// moves (endoverend, runsout, stuckgrain, earlyforonce, quicksand): the wood and the glass turn, the sand slides over to
// the lower side and the face stays on top. It slips through the neck as the grains do, only the other way.
//
//   sandOf(me).up                    how many grains are above now; set(me, n) puts that many there
//   showing(g, view)                 what it shows of itself for as long as g goes on (see `view`), until showing(g, null)
//   await turnOver(g, { dir, ... })  over it goes, on the ground or in the air

import { clockNow } from '../clock.js';
import { animate, clamp, easeInOut, isCurrent } from '../core.js';
import { idleIsHeld } from '../companion.js';
import { inkAt } from '../ink.js';
import { blit } from '../pixels.js';
import { buildCompanion } from '../rig.js';
import { props } from '../stage.js';
import { hatBack, hatOff } from './hatoff.js';

export const ALL = 26;                     // grains
const W = 13, H = 15, MID = 6, AT_FIRST = 14;
const EACH = 10000, LAST = 15000, FEW = 4;  // how long a grain takes (ms), and one of the last few
const FLOW = 150;                          // ... and a glint in the thread of sand, or one of those few, for a square of it

// The squares inside each glass, from the top down: the first and the last column of each row.
const SPAN = { 2: [2, 10], 3: [2, 10], 4: [2, 10], 5: [3, 9], 6: [5, 7], 8: [5, 7], 9: [3, 9], 10: [2, 10], 11: [2, 10], 12: [2, 10] };
const squares = rows => rows.flatMap(r => { const [a, b] = SPAN[r]; return Array.from({ length: b - a + 1 }, (_, i) => [r, a + i]); });
const byWeight = (list, weight) => [...list].sort((a, b) => weight(...b) - weight(...a));
const away = c => Math.abs(c - MID);
// In which order sand fills them: the funnel above (its middle goes first as it empties), the heap below, and lying on its side, `low`
// the side that is down (1: the right one of its drawing).
const ABOVE = byWeight(squares([3, 4, 5, 6]), (r, c) => r * 2 + away(c) * 0.3), BELOW = byWeight(squares([8, 9, 10, 11, 12]), (r, c) => r * 1.9 - away(c));
const LYING = Object.fromEntries([1, -1].map(low => [low, [[2, 3, 4, 5, 6], [8, 9, 10, 11, 12]].map(rows => byWeight(squares(rows), (r, c) => low * c * 10 - Math.abs(r - (rows[0] + 2)) * 0.1))]));

const sands = new WeakMap();               // companion -> { up, at (since when), view, tints }
export function sandOf(me) {
  if (!sands.has(me)) sands.set(me, { up: AT_FIRST, at: clockNow(), view: null, tints: null });
  return sands.get(me);
}
// How many are above at `now`. The last one never goes by itself: it waits for somebody.
const takes = up => (up > FEW ? EACH : LAST);
function above({ up, at }, now) {
  for (let left = now - at; up > 1 && left >= takes(up); up--) left -= takes(up);
  return up;
}
// ... and how long ago the last one of those that went did, with `left` above now (Infinity: none has).
function went({ up, at }, now, left) {
  if (up <= left) return Infinity;
  for (; up > left; up--) at += takes(up);
  return now - at;
}
export const grains = me => above(sandOf(me), clockNow());
// So many are above from now on. tints: the colors of those below, in the order they came down in ('1' to '6', null: sand), until it is
// turned over the next time.
export function setGrains(me, n, tints = null) { Object.assign(sandOf(me), { up: clamp(Math.round(n), 0, ALL), at: clockNow(), tints }); }
// The colors for those below when each row of the heap has one of its own, from the bottom up ('1' to '6').
export const inLayers = letters => BELOW.map(([r]) => letters[12 - r] || null);
// The same for a heap of `down` with one color under the other all over it, like the bows of a rainbow: `letters`, the last one on top.
// The one on top has come as far as `wide` squares from the middle by now; further out it isn't there yet.
export function inBows(down, letters, wide = W) {
  const heap = BELOW.slice(0, down), top = {};
  for (const [r, c] of heap) top[c] = Math.min(top[c] ?? H, r);
  return heap.map(([r, c]) => letters[letters.length - 1 - (r - top[c]) - (away(c) > wide ? 1 : 0)] || null);
}

// ---------- how it looks ----------
// What a move shows of it instead:
//   up       how many are above (left out: as many as there are)
//   down     how many are below (left out: all the others)
//   runs     false: the thread of sand stands still; 0: there is none; a number: how much faster it runs than by itself
//   thread   a list of its own in place of the thread: [[row, letter], ...]; null: as its drawing has it just then
//   falls    in place of the thread, the row one grain is in on its way down
//   tints    the colors of those below, one by one
//   lies     1 or -1: on its side, that side of its drawing down
//   over     true: everything the other way up, its face as well (the glass is turned by half a turn)
//   face     null: no face; else where it draws the face itself: how far that is on its way down to the neck, 0 (at home) to 1
//   more     squares on top of it all: [[row, column, letter], ...]
//   from     its rows above this one aren't there
// (The one before stays when it says the same, so a move may say it in every frame.)
export function showing(g, view) {
  const q = sandOf(g.me), was = q.view?.view;
  q.view = view && { g, view: was && same(was, view) ? was : view };
}
function same(a, b) {
  if (a === b || !a || !b || typeof a !== 'object' || typeof b !== 'object') return a === b;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every(k => same(a[k], b[k]));
}

const stepsOf = (v, now) => Math.floor(now / FLOW * (v?.runs || 1));
const DROP = 16;                           // (how many steps it is from one of the last few to the next)

// Its face, drawn by hand: k of the way down to the neck, `eyes` as in its pose.
function facePx(k, eyes) {
  if (k <= 0) {
    const d = eyes === 'left' ? -1 : eyes === 'right' ? 1 : 0, shut = eyes === 'closed' || eyes === 'sleep';
    return [...[3 + d, 8 + d].flatMap(c => (shut ? [[3, c - d, 'K'], [3, c - d + 1, 'K']] : [[2, c, 'w'], [2, c + 1, 'K'], [3, c, 'K'], [3, c + 1, 'K']])), [4, 6, 'm'], [4, 2, 'p'], [4, 10, 'p']];
  }
  if (k < 0.4) return [[3, 4, 'K'], [4, 4, 'K'], [3, 8, 'K'], [4, 8, 'K']];
  if (k < 0.75) return [[5, 5, 'K'], [5, 7, 'K']];
  return [[6, 6, 'K']];
}

// Its whole drawing as it is now: 15 rows of 13 letters.
function drawn(art, v, up, now, eyes) {
  const rows = art.map(row => [...row]), down = v.down ?? ALL - up, low = v.lies, lay = low ? LYING[low] : [ABOVE, BELOW], sand = new Set();
  const key = (r, c) => r * W + c, home = (r, c) => 'pm'.includes(rows[r][c]);
  for (const r of Object.keys(SPAN)) for (let c = SPAN[r][0]; c <= SPAN[r][1]; c++) if (!home(r, c)) rows[r][c] = 'G';
  rows[7][MID] = 'G';
  lay.forEach((list, i) => { for (const q of list.slice(0, i ? down : up)) sand.add(key(...q)); });
  // Lit from the left, and lying from above.
  const lit = low === -1 ? 1 : -1;
  for (const k of sand) {
    const r = Math.floor(k / W), c = k % W;
    if (!home(r, c)) rows[r][c] = (!sand.has(key(r, c + lit)) ? 't' : !sand.has(key(r, c - lit)) ? 's' : 'S');
  }
  if (!low) v.tints?.forEach((ch, i) => { const [r, c] = BELOW[i] || []; if (ch && i < down) rows[r][c] = ch; });
  // The thread: out of the neck, down to the heap, a glint running along it.
  let end = 7;
  while (end < 12 && !sand.has(key(end + 1, MID))) end++;
  if (v.thread) for (const [r, ch] of v.thread) rows[r][MID] = ch;
  else if (v.falls !== undefined) { if (v.falls <= end) rows[v.falls][MID] = 't'; }
  else if (!low && v.runs !== 0 && up > 0) {
    const at = v.runs === false ? 0 : stepsOf(v, now);
    // (Of the last few one at a time falls down there, and then none for a while.)
    for (let r = sand.has(key(6, MID)) ? 6 : 7; r <= end; r++) if (v.thread === null) rows[r][MID] = null; else if (up > FEW) rows[r][MID] = ((r - at) % 4 + 4) % 4 ? 'S' : 't'; else if (r === 7 + at % DROP) rows[r][MID] = 't';
  }
  if (v.face !== undefined && v.face !== null) for (const [r, c, ch] of facePx(v.face, eyes)) rows[r][c] = ch;
  for (const [r, c, ch] of v.more || []) rows[r][c] = ch;
  for (let r = 0; r < (v.from || 0); r++) rows[r].fill('.');
  return rows;
}

// companion -> the last one and all it was made of: it stays the same one as long as none of that is another. (It is asked for in every
// frame, also while nothing happens at all: then nothing new is made.)
const ready = new WeakMap();
function patch(me) {
  const q = sandOf(me), held = idleIsHeld(me), now = held ? 0 : clockNow(), { body } = me.look.design || me.design;
  const view = !held && q.view && isCurrent(q.view.g) ? q.view.view : null, bare = me.pose.variant === 'bare', plain = !view && !bare;
  const left = held ? AT_FIRST : above(q, now), up = view?.up ?? left, art = bare ? body.variants.bare.art : me.view === 'side' && body.side ? body.side.art : body.art;
  // (Left to itself, the glint in the thread is its drawing's own, and one of the last few is seen falling.)
  const falls = plain && left <= FEW ? 7 + Math.min(H, Math.floor(went(q, now, left) / FLOW)) : null;
  const step = plain || view?.runs === false || view?.runs === 0 || view?.thread !== undefined || view?.falls !== undefined ? 0 : stepsOf(view, now) % (up > FEW ? 4 : DROP);
  const eyes = view?.face === undefined || view.face === null ? null : me.pose.blink ? 'closed' : me.pose.eyes, last = ready.get(me);
  if (last && last.view === view && last.tints === q.tints && last.art === art && last.ink === body.ink && last.up === up && last.falls === falls && last.step === step && last.eyes === eyes) return last.patch;
  const v = view || (bare ? {} : falls === null ? { thread: null } : { falls });
  let rows = drawn(art, { tints: v.over ? null : q.tints, ...v }, up, now, eyes), inks;
  if (v.over) {
    rows = rows.reverse().map(row => row.reverse());
    if (body.ink) inks = rows.map((row, r) => row.map((_, c) => inkAt(body, 'front', W - 1 - c, H - 1 - r)));
  }
  const made = { col: 0, row: 0, rows, ...(inks && { inks }) };
  ready.set(me, { view, tints: q.tints, art, ink: body.ink, up, falls, step, eyes, patch: made });
  return made;
}

// ---------- turning over ----------
// Turned by `a` (0 to half a turn) it stands on one corner of its wood after the other: how far its middle has come along the ground
// by then, and how high it is over it, in its pixels. (As high, it reaches over its middle.)
const QUARTER = Math.PI / 2, CORNERS = [[5.5, 7.5], [6.5, 6.5], [6.5, -6.5], [5.5, -7.5]];
export function tipped(a) {
  let k = 0, at = CORNERS[0][0];
  while (k < 3 && a > (k + 1) * QUARTER / 2) { const [p, q] = [CORNERS[k], CORNERS[++k]]; at += Math.hypot(q[0] - p[0], q[1] - p[1]); }
  const [x, y] = CORNERS[k], cos = Math.cos(a), sin = Math.sin(a);
  return { x: at - x * cos + y * sin, high: x * sin + y * cos };
}
export const ALONG = tipped(Math.PI).x;    // ... and how far half a turn takes it

// Turned by `a` toward dir (1: to the right), with `up` grains above as it began. Where it is meanwhile is up to who turns it.
export function atAngle(g, a, dir, up) {
  const me = g.me, p = me.pose, past = a > QUARTER, k = past ? Math.PI - a : a, deg = k * 180 / Math.PI;
  me.rotAround = 'center';
  me.rot = dir * a;
  p.variant = past || deg > 28 ? 'bare' : null;
  showing(g, { up: past ? ALL - up : up, runs: p.variant ? 0 : false, ...(past && { over: true }), ...(p.variant && { face: deg <= 40 ? 0 : deg <= 62 ? 0.3 : deg <= 82 ? 0.6 : 1 }), ...(deg > 56 && { lies: past ? -dir : dir }) });
}
// Upright again: what was below is above.
export function turnedOver(g, up) {
  const me = g.me;
  upright(g);
  setGrains(me, ALL - up);
}
export function upright(g) {
  const me = g.me;
  Object.assign(me, { rot: 0, rotAround: 'feet', jump: 0 });
  me.pose.variant = null;
  showing(g, null);
}

// Over it goes on the spot, `high` of its pixels off the ground (and with each(t) every frame, 0 to 1).
export async function turnOver(g, { dir = 1, ms = 620, high = 5, each = () => {} } = {}) {
  const me = g.me, up = grains(me), j0 = me.jump;
  return keepsHat(g, async () => {
    try {
      await animate(ms, g, t => {
        const a = Math.PI * easeInOut(t);
        atAngle(g, a, dir, up);
        me.jump = Math.max(j0 * (1 - t) + 4 * high * me.s * t * (1 - t), (tipped(a).high - H / 2) * me.s);
        each(t);
      });
      turnedOver(g, up);
    } finally { upright(g); }
  });
}

// A hat doesn't turn over with it: it stays up there, the right way up, on whatever is at the top just then.
function hatOf(me) {
  const look = me.look, design = look.design || me.design, as = outfit => buildCompanion(design, { ...me.pose, swap: null, patch: null, variant: null, view: 'front', face: 1, outfit, eyeColors: look.eyes, ...me.shapes.normal }, 0).px;
  const bare = new Set(as({ ...me.outfit, head: 'none' }).map(q => q.slice(0, 3).join()));
  return as(me.outfit).filter(q => !bare.has(q.slice(0, 3).join()));
}
// (script gets it: `at`, once that is set, is where it is instead, { x, y } on screen.)
export async function keepsHat(g, script) {
  const me = g.me, px = me.outfit.head === 'none' || me.hatRides ? [] : hatOf(me);
  if (!px.length) return script({});
  const hat = { kind: 'hourglasshat', owner: me, at: null, drawFront(now) {
    if (hat.at) blit(px, hat.at.x, hat.at.y + H * me.s, me.s, now, me.look);
    else blit(px, me.x, me.y - me.jump - (tipped(Math.abs(me.rot)).high - H / 2) * me.s, me.s, now, me.look);
  } };
  me.hatRides = true;
  hatOff(me);
  props.add(hat);
  try { return await script(hat); } finally {
    props.delete(hat);
    delete me.hatRides;
    hatBack(me);
  }
}

export default {
  label: 'Running sand',
  patch,
};
