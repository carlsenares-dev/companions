// The player skins' bed and a wall of cushions round it, as things that stand there by themselves: they
// draw, answer and change when they're told, and never move anybody. Not an ability itself: playerbed.js sleeps in it.
//
// The bed is a plain one, seen from its foot end: a wooden headboard, a pillow before it, and a blanket in its maker's own
// colors (playerblocks.js) that hangs down to a low rail on short feet. Whoever is in it looks out over the blanket, from the
// front as ever. It's drawn in two layers, the headboard and the pillow behind them, the blanket and the rail in front, and
// empty it's a whole bed, too. It goes into a pocket: it can be any size up to its own.
//
// Both stand on a surface and go along with it, and come down by themselves when it's gone or no longer reaches under all of them. They belong to
// nobody's run (owner null), so whoever puts one down also ends it: packs() is the tidy end, breaks()
// the other one. Both work at any moment, also halfway through putting it down.
//
// All sizes are its maker's pixels, across from the bed's `x` and up from the ground.
//
// Known limits:
// - While a bed for two still grows its owner is made bigger or smaller: the other one lands beside its place, and is put right once they sleep.
// - A page that takes the whole runtime down leaves whoever lay in one lifted, on objects that nobody draws any more.
// - Its window gets narrower just as somebody hops out: it ends that hop, half a second at most, and falls or moves on from there.
// - With a tall hat on, the first jump into it can touch a line or a window low above it.
// - A shared bed that has no room any more, as its maker is made bigger near the end of a window, is gone, and both are up.
// - Its window gets so narrow that there's no room on either side to get out, and somebody else stands right under it: it hops down there, and they make room by themselves.
// - The blanket of the first of two (clothsFor) that is white all over has a stripe nobody sees.
// - Somebody made bigger in the moment before it gets out can land a little in the bed next to it; it makes room by itself.

import { clockNow } from '../clock.js';
import { env, density, animate, clamp, lerp, rand, easeInOut } from '../core.js';
import { bodyAt, spotScale } from '../companion.js';
import { sleepStyle } from '../catalog.js';
import { freeBeside, closestIn } from '../apart.js';
import { nextChange } from '../changes.js';
import { baseOf } from '../travel.js';
import { FLOOR, restsOnFloor, visibleOn, showsAt } from '../world.js';
import { alongEdge } from '../edges.js';
import { props } from '../stage.js';
import { drawingOf } from '../drawings.js';
import { inkAt } from '../ink.js';
import { keeps } from '../lost.js';
import { evilLook } from '../skins.js';
import { apart, mixHex } from '../color.js';
import * as fx from '../particles.js';
import { blockKey } from '../building.js';
import { HIGH, LONG, drawBlock, burst, ownColor } from './playerblocks.js';
import { cushion, drawCushion, whereIs, toss, tumble, fluff, dust } from './playerbox.js';
import { designOf } from './weapons.js';

const STROLL = 60;               // it goes this far at most to where there's room
const HEM = '#FBF6EC', HEM_DARK = '#D9CFBE', SHEET = ['#FFFFFF', '#F1EDE6', '#D3CBBF'];
const lookOf = me => (me.evil ? evilLook(me.design, me.look) : me.look);

// ---------- room ----------
// Where along its surface there's room for something of its own, as near as possible: `left` and
// `right` of its pixels to either side of it and `tall` high: { ledge, x } (x on screen), or null.
// Off the ends, off the screen, under something low, on text or on top of anyone else (but `mates`) or of
// something they built (`takes` of a thing: the box it takes on screen) there isn't. near: as close as possible to there.
export function roomFor(me, left, right, tall, mates = [], near = me.x) {
  const base = me.anchor && baseOf(me.anchor), q = base?.geom(), s = me.s;
  if (!q || (base !== FLOOR && base.kind !== 'edge') || q.sit === false) return null;
  if ((q.room != null && q.room < tall * s) || q.y < tall * s) return null;
  const lo = Math.max(q.x1, 0) + left * s, hi = Math.min(q.x2, env.W) - right * s;
  if (hi < lo) return null;
  let free = freeBeside(me, { but: mates, boxOf, over: -1 })(lo, hi, q.y, s, { l: -left * s, r: right * s, t: q.y - tall * s, b: q.y });
  for (const o of takenIn({ l: -Infinity, r: Infinity, t: q.y - tall * s, b: q.y })) {
    const from = o.l - (right + 1) * s, to = o.r + (left + 1) * s;
    free = free.flatMap(([a, b]) => (to <= a || from >= b ? [[a, b]] : [[a, from], [to, b]].filter(([u, v]) => u <= v)));
  }
  const good = x => Math.abs(x - me.x) <= STROLL * s
    && (base !== FLOOR || restsOnFloor(x - left * s, x + right * s)) && visibleOn(base, x, q.y, s)
    && [1 - left, 0, right - 1].every(d => showsAt(base, x + d * s, q.y - tall * s + s));
  const x = closestIn(free.flatMap(([a, b]) => [clamp(near, a, b), a, b]).filter(good).map(at => [at, at]), near);
  return x === null ? null : { ledge: base, x };
}
// The boxes of what stands in that part of the screen and takes room there (`takes`), but not of `but`.
export const takenIn = ({ l, r, t, b }, but = null) => [...props].filter(p => p !== but).map(p => p.takes?.()).filter(o => o && o.l < r && o.r > l && o.t < b && o.b > t);
// The room a sleeper takes, with something round it (a bed, a box) wider than itself.
function boxOf(o, x, y, s, rest) {
  const box = bodyAt(o, x, y, s, rest), out = o.sleeping ? 4 * s : 0;
  return { ...box, l: box.l - out, r: box.r + out };
}

// ---------- what both the bed and the fort have ----------
// Asleep, how much higher the blanket is just now.
export const breathing = (me, now) => Math.round((1 + Math.sin(now / 950)) * me.s * 0.5) / me.s;
// The color at the end of an arm or a leg: of a square in the last row of its drawing (with that key: ink.js), or of
// `tag` where it has none.
export function endColor(me, key, col, tag) {
  const look = lookOf(me), { body } = look.design || me.design, rows = drawingOf(body, key), ch = rows?.at(-1)[col];
  return look.color(ch ? '@' + ch : tag, 0, 0, clockNow(), ch && inkAt(body, key, col, rows.length - 1));
}
// Its foot i (0 left, 1 right) from below, the heel at (x, y) on screen, turned: a sole in its shoe's own color.
export function sole(me, i, x, y, turn, size = 1) {
  const legs = designOf(me).body.legs || {}, each = Array.isArray(legs.art?.[0]), color = endColor(me, each ? `leg.${i}` : 'leg', 1, legs.foot ? '@feet' : '@legs'), ctx = env.ctx;
  ctx.save();
  ctx.translate(x, y); ctx.rotate(turn); ctx.scale(size * me.s, size * me.s);
  const box = (c, l, low, w, h) => { ctx.fillStyle = c; ctx.fillRect(l, -low - h, w, h); };
  box(color, -2, 0, 4, 4.6); box(color, -1.5, 4.6, 3, 0.5);
  box('rgba(255, 255, 255, 0.3)', -1.5, 4.1, 3, 1); box('rgba(255, 255, 255, 0.16)', -2, 0, 0.7, 4.6);
  box('rgba(0, 0, 0, 0.3)', -1.2, 0.8, 2.4, 1); box('rgba(0, 0, 0, 0.3)', -1.2, 2.6, 2.4, 0.9);
  ctx.restore();
}

// Whether a window ends before all of something does that stands on `ledge` at x, from l to r of its pixels. Where only the screen ends, or something lies
// in front, the window goes on: from, to and alongEdge in edges.js.
function endsUnder({ ledge, x, s }, { l, r }) {
  const edge = alongEdge(ledge).geom();
  return x + (l + 1) * s < (edge.from ?? edge.x1) || x + (r - 1) * s > (edge.to ?? edge.x2);       // (a pixel over the end is none)
}

// ---------- the bed's sizes ----------
// It's seen from the front. Across it, `c` counts from the inner side of one board to the other: with dir 1 from the left, with -1 from the right.
export const MATTRESS = 6;       // how high its upper side is
export const TALL = 16;          // how high the bed is with somebody lying in it
const RAIL = [1, 3], BOARD = 2, HEADBOARD = 14;
const WIDE = 14;                                     // the mattress of a bed for one; the bed's `x` is its middle
// Who made it, lying: where it is, half its width, how high up and how high the blanket goes on it: all but its face is under it.
export const OWN = { c: WIDE / 2, half: 4, up: 3, high: 9 };
const STANDS = MATTRESS + 17;                        // the room over the bed: it stands up in it
const PILLOW = 6;
const pillowFor = (c, half) => ({ c: c - half - 2, w: 2 * half + 4, h: PILLOW });

// Where all of it is, from its `x`; bare: without a frame.
const framed = plan => { const { dir, head, inside, bare } = plan, far = bare ? 0 : BOARD, a = head + far, b = inside - head + far; return { ...plan, l: dir > 0 ? -a : -b, r: dir > 0 ? b : a }; };
export const bedOfOne = (dir = 1) => framed({ dir, head: OWN.c, inside: WIDE, pillows: [pillowFor(OWN.c, OWN.half)] });
// For its maker and one `half` as wide as that beside it, on the side dir, whose middle is at `guest`. What it has of a bed for one stays where it is.
export function bedOfTwo(half, dir = 1) {
  const wide = Math.ceil(2 * half) + 6, guest = WIDE - 1 + wide / 2;
  return framed({ dir, head: OWN.c, inside: WIDE - 1 + wide, guest, pillows: [pillowFor(OWN.c, OWN.half), { c: WIDE, w: wide - 2, h: PILLOW }] });
}
// For somebody who sleeps there already, `half` as wide as that, with its middle at the bed's `x`; bare: only a pillow (its lower edge `up`) and a blanket.
export function bedUnder(half, dir = 1, { bare = false, up = MATTRESS } = {}) {
  const guest = bare ? half + 1.5 : Math.max(WIDE / 2, Math.ceil(half) + 4);
  return framed({ dir, head: guest, inside: 2 * guest, guest, bare, pillows: [bare ? { c: 0, w: 2 * guest, h: 8, up } : pillowFor(guest, guest - 3)] });
}
// Somebody's size on that surface, in me's pixels (it may be another one where it is now), or in those of a bed that is there (its `s`): half of
// its width, how high its body is and how long its legs; alike: it's a player skin, too.
export function sizeOn(me, o, ledge, s = spotScale(me, { ledge })) {
  const k = spotScale(o, { ledge }) / s, { bw, bh, leg } = o.shapes.normal;
  return { half: bw / 2 * k, body: bh * k, legs: leg * k, k, alike: sleepStyle(o.design) === 'playerbed' };
}
// How one of that size lies in a bed: how high the blanket goes on it, and how high up it is (a low one on its pillow), so that its face looks out.
// Another player skin lies in it as its maker does (13 of its pixels high, without legs).
export const sitsIn = ({ body, alike }) => ({ high: OWN.high, up: Math.max(1, Math.round(OWN.high - (alike ? (OWN.high - OWN.up) / 13 : 1 / 4) * body)) });
// The room it takes for roomFor: [left, right, tall]; and in a wall (wallPlaces) `thick` cushions thick.
export const roomOf = ({ l, r }, thick = 0, tall = thick ? WALL : STANDS) => [1 - l + thick * LONG, 1 + r + thick * LONG, thick ? rowsFor(tall) * HIGH + thick * HIGH : tall];

// ---------- what its blanket is sewn from ----------
// `of`: one of its maker's main colors (ownColor), or one of DYED. stripe: one along its turned-down edge, which is of the same cloth then; null: that edge is plain linen.
const OWN_CLOTH = { of: 'bright', stripe: null }, SHADE = 'rgba(40, 20, 20, 0.22)', SHINE = 'rgba(255, 255, 255, 0.22)';
const DYED = { white: HEM, dark: '#474C63' };
const clothColor = (me, of) => DYED[of] ?? ownColor(me, of);
// For two who have a bed each, where one has to see from afar whose is whose: [a's, b's]. In the main color of each; where those are alike b's is another
// one, the first that clearly differs from a's, or else the one that differs most. Colors that move could come past each other at any time: two of those have dyed ones.
const DIFFER = 0.2;              // (OKLab)
const CLOTHS = [{ of: 'main', stripe: 'bright' }, { of: 'bright', stripe: 'main' }, { of: 'white', stripe: 'main' }, { of: 'dark', stripe: 'main' }];
export function clothsFor(a, b) {
  const moves = me => !!(me.look?.fx || me.look?.moves);
  if (moves(a) && moves(b)) return [{ of: 'white', stripe: 'main' }, { of: 'dark', stripe: 'main' }];
  const seen = (me, of) => { const c = clothColor(me, of); return c[0] === '#' ? c : mixHex(ownColor(me, 'main'), 1.42); };       // (a veil makes it that much lighter)
  const far = ({ of }) => apart(seen(a, 'main'), seen(b, of));
  return [CLOTHS[0], CLOTHS.find(q => far(q) >= DIFFER) ?? CLOTHS.reduce((best, q) => (far(q) > far(best) ? q : best))];
}

// ---------- the bed ----------
const WOOD = ['#D2A878', '#B98A5C', '#8F6641'];
const TINY = 0.24;               // as it comes out of a pocket
const PACKS = 280, FLIES = 240;  // ms in which it gets small again, and is in the pocket

// On `ledge` with its `x` at x on screen, made by me: nothing of it is there yet, but there's room taken for it (takes).
// `cloth`: another blanket than its own ({ of, stripe }, clothsFor).
// `plan`: bedOfOne, bedOfTwo or bedUnder; `hangs`: how far the blanket hangs down over the edge somebody sits on.
//   size                   0..1: how much of it is there (`tiny`: as it comes out of a pocket); one that is held stands on the point held() on screen
//   s                      its scale: its maker's, whatever that is just now, until staysSo(): from then on it keeps the one it has
//   becomes(plan)          it's another one at once, where it stands
//   middle()               the middle of its foot on screen
//   grow(g, { soft })      it gets as big as it is, with a plop or softly; stands() at once
//   widen(g, plan)         it becomes a bed for two
//   bounce(g, much, ms)    somebody dropped into it
//   xOf(c)                 where that is, in its pixels from its x
//   under                  who the blanket is over: [{ who, k, c, half, high }]: k how far, 0..1, c its middle, high how high the blanket is on it then (sitsIn)
//   blanket                from and to where it reaches
//   calm                   everybody in it sleeps: the blanket breathes, and it need not be drawn often
//   packs({ to })          it gets small, and goes into the pocket of who made it (to() is a point on screen) or, without, it's gone
//   breaks()               it's gone at once
//   each(now)              asked in every frame, before it's drawn
export function makeBed(me, { ledge, x }, plan = bedOfOne(), { cloth = OWN_CLOTH } = {}) {
  const q0 = ledge.geom(), asleep = nextChange(now => breathing(bed, now));
  let its = null;
  const bed = { kind: 'playerbed', owner: null, by: me, ledge, dx: x - q0.x1, x, y: q0.y, tiny: TINY, cloth, size: 0, squash: 0, held: null, under: [], calm: false, each: null, going: null,
    get s() { return its ?? me.s; },
    redraw: now => bed.calm && (asleep(now) - now > 130 ? 'calm' : 'drift') };
  bed.staysSo = () => { its ??= me.s; };
  bed.becomes = ({ l, r, dir, head, inside, bare = false, hangs = 0, pillows }) => { Object.assign(bed, { l, r, dir, head, inside, bare, hangs, pillows: pillows.map(q => ({ ...q })), blanket: { from: 0, to: inside } }); };
  bed.becomes(plan);
  const at = () => { const q = bed.ledge.geom(); if (q) { bed.x = q.x1 + bed.dx; bed.y = q.y; } return bed; };
  bed.at = at;
  bed.xOf = c => bed.dir * (c - bed.head);
  const middle = () => { const o = at(); return { x: o.x + (bed.l + bed.r) / 2 * bed.s, y: o.y }; };
  bed.middle = middle;
  bed.takes = () => { const o = at(), { s } = bed; return { l: o.x + (bed.l - 1) * s, r: o.x + (bed.r + 1) * s, t: o.y - TALL * s, b: o.y }; };

  bed.stands = () => { bed.size = 1; bed.held = null; };
  bed.grow = async (g, { ms = 300, soft = false } = {}) => {
    const k0 = bed.size;
    bed.held = null;
    await animate(ms, g, t => { bed.size = lerp(k0, 1, soft ? easeInOut(t) : 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2); });
    bed.size = 1;
    if (!soft) for (const c of [0, bed.inside]) dust(bed, at, bed.xOf(c), 3);
  };
  bed.bounce = async (g, much = 1, ms = 320) => { await animate(ms, g, t => { bed.squash = 0.13 * much * (1 - t) * Math.cos(t * Math.PI * 2.5); }); bed.squash = 0; };
  bed.widen = async (g, next, { ms = 320 } = {}) => {
    const { l, r, inside } = bed, more = next.pillows.slice(bed.pillows.length).map(q => ({ ...q, h: 0, to: q.h }));
    bed.pillows.push(...more);
    await animate(ms, g, t => {
      const e = 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2;
      Object.assign(bed, { l: lerp(l, next.l, e), r: lerp(r, next.r, e), inside: lerp(inside, next.inside, e) });
      bed.blanket.to = bed.inside;
      for (const q of more) q.h = q.to * Math.min(1, e);
    });
    dust(bed, at, bed.xOf(bed.inside), 3);
  };

  bed.packs = ({ to = null } = {}) => {
    if (bed.going || !props.has(bed)) return;
    bed.going = { t0: clockNow(), to, size: bed.size, from: null };
    Object.assign(bed, { calm: false, each: null, squash: 0 });
    for (const q of bed.under) q.from = q.k;
  };
  bed.breaks = () => {
    if (!props.has(bed)) return;
    props.delete(bed);
    if (!bed.size) return;
    const { s } = bed, o = bed.held?.() ?? middle(), wide = (bed.r - bed.l) / 2 * bed.size;
    fx.puff(o.x, o.y - 4 * bed.size * s, s);
    for (let k = 0; k < 12 * bed.size; k++) fx.emit({ kind: 'square', x: o.x + rand(-wide, wide) * s, y: o.y - rand(1, 8) * bed.size * s, vx: rand(-9, 9) * s, vy: -rand(3, 10) * s, g: 24 * s, life: rand(320, 620), size: rand(0.8, 1.4), color: k % 3 ? ownColor(me, k % 2 ? 'main' : 'bright', k) : WOOD[k % 2], fade: 1 });
  };
  function leaves(now) {
    const { t0, to, size } = bed.going, t = now - t0, e = easeInOut(clamp(t / PACKS, 0, 1)), last = to ? TINY : 0;
    for (const q of bed.under) q.k = q.from * (1 - e);
    if (t < PACKS) { bed.size = lerp(size, Math.min(size, last), e); return; }
    const from = bed.going.from ??= bed.held?.() ?? middle(), k = to ? clamp((t - PACKS) / FLIES, 0, 1) : 1, h = to?.();
    if (k >= 1) { props.delete(bed); if (!to) fx.puff(from.x, from.y - 2 * bed.s, bed.s); return; }
    bed.size = Math.min(size, TINY) * (1 - 0.6 * k * k);
    bed.held = () => ({ x: lerp(from.x, h.x, k), y: lerp(from.y, h.y, k) - 4 * 5 * bed.s * k * (1 - k) });
  }

  // ----- drawing -----
  // A box of it: from c on so wide, from so high on so high. All of it is made smaller, or squashed, toward the middle of its foot.
  function paint(color, c, low, w, h) {
    const { s, size, squash } = bed, o = bed.base, m = o.m, wide = size * (1 + squash) * s, tall = size * (1 - squash) * s;
    const a = bed.xOf(c) - m, b = bed.xOf(c + w) - m, x0 = Math.round(o.x + Math.min(a, b) * wide), x1 = Math.round(o.x + Math.max(a, b) * wide), y0 = Math.round(o.y - (low + h) * tall), y1 = Math.round(o.y - low * tall);
    env.ctx.fillStyle = color; env.ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
  }
  function behind() {
    const { inside, bare } = bed;
    if (!bare) {
      // The headboard, its posts a little higher.
      paint(WOOD[1], 0, RAIL[1], inside, HEADBOARD - 1 - RAIL[1]); paint(WOOD[0], 0, HEADBOARD - 2, inside, 1); paint(WOOD[2], 0, RAIL[1], inside, 1);
      paint(SHEET[1], 0, RAIL[1], inside, MATTRESS - RAIL[1]); paint(SHEET[0], 0, MATTRESS - 1, inside, 1);
      for (const c of [-BOARD, inside]) { paint(WOOD[1], c, 0, BOARD, HEADBOARD); paint(WOOD[0], bed.dir > 0 ? c : c + 1, 0, 1, HEADBOARD); paint(WOOD[0], c, HEADBOARD - 1, BOARD, 1); }          // (the light comes from the left, whichever way round it is)
    }
    for (const { c, w: all, h, up = MATTRESS } of bed.pillows) {
      const w = Math.min(all, inside - c);              // (while it gets wider the new one isn't all in it yet)
      if (h < 2 || w < 3) continue;
      paint(SHEET[1], c + 1, up, w - 2, h); paint(SHEET[1], c, up + 1, w, h - 2);
      paint(SHEET[0], c + 1, up + h - 1, w - 2, 1); paint(SHEET[2], c + 1, up, w - 2, 1);
    }
  }
  // How high the blanket is at c, without anybody and with whoever is under it.
  const flat = () => (bed.bare ? Math.min(3, ...bed.under.map(q => q.high)) - bed.hangs : MATTRESS + 1);
  const over = (q, c) => q.high - Math.max(0, Math.ceil(Math.abs(c - q.c) - q.half - 0.5));
  const topAt = (c, breath) => bed.under.reduce((top, q) => Math.max(top, lerp(flat(), over(q, c) + breath, q.k)), flat());
  function blanket(now) {
    const { from, to } = bed.blanket, low = bed.bare ? -bed.hangs : RAIL[1] - 1, breath = bed.calm ? breathing(bed, now) : 0, { of, stripe } = bed.cloth;
    const main = ownColor(me, 'main'), cloth = clothColor(me, of), line = stripe && clothColor(me, stripe);       // (all in one color, another one is only a veil over it)
    // Turned down along its upper edge.
    const strip = (a, b, top) => {
      paint(main, a, low, b - a, top - low); paint(cloth, a, low, b - a, top - low);
      paint(SHADE, a, low, b - a, 1);
      if (line) { paint(main, a, top - 3, b - a, 1); paint(line, a, top - 3, b - a, 1); paint(SHINE, a, top - 1, b - a, 1); }
      else { paint(HEM_DARK, a, top - 3, b - a, 1); paint(HEM, a, top - 2, b - a, 2); }
    };
    // One strip for as long as it's as high.
    for (let a = from; a < to - 0.01;) {
      let b = Math.min(to, Math.floor(a) + 1);
      const top = topAt((a + b) / 2, breath);
      while (b < to - 0.01 && topAt((b + Math.min(to, b + 1)) / 2, breath) === top) b = Math.min(to, b + 1);
      strip(a, b, top);
      a = b;
    }
  }
  function front(now) {
    const { inside, bare } = bed, [low, rail] = RAIL;
    if (!bare) { paint(WOOD[1], 0, low, inside, rail - low); paint(WOOD[0], 0, rail - 1, inside, 1); paint(WOOD[2], 0, low, inside, 1); }
    blanket(now);
    if (!bare) for (const c of [-BOARD, inside]) { paint(WOOD[1], c, 0, BOARD, rail + 1); paint(WOOD[0], bed.dir > 0 ? c : c + 1, 0, 1, rail + 1); paint(WOOD[0], c, rail, BOARD, 1); paint(WOOD[2], c, 0, BOARD, 1); }
  }
  const inHand = () => !!bed.held || bed.size < 0.5;       // (small, it's in front of who holds it)
  const place = () => { const q = bed.held?.() ?? middle(); bed.base = { x: q.x, y: q.y, m: (bed.l + bed.r) / 2 }; };
  // Whether its ground is gone from under it: no surface under its x any more, or none under all of it. (A pillow and a blanket alone lie as well as whoever has them.)
  function lost() {
    const q = bed.ledge.geom(), { x } = at();
    return !q || x < q.x1 || x > q.x2 || (!bed.bare && endsUnder(bed, bed));
  }
  bed.draw = now => {
    if (lost()) { bed.breaks(); return; }
    bed.each?.(now);
    if (bed.going) leaves(now);
    if (!props.has(bed) || !bed.size || inHand()) return;
    place(); behind();
  };
  bed.drawFront = now => {
    if (!props.has(bed) || !bed.size) return;
    at(); place();
    if (inHand()) behind();
    front(now);
  };
  props.add(bed);
  return bed;
}

// ---------- the wall ----------
export const WALL = 19;          // how high it is in there, whatever it stands round
export const rowsFor = tall => Math.ceil(tall / HIGH - 0.2);
// Places for its cushions round a bed from l to r: up both sides, and over the top. `thick`: one or two cushions thick; `tall`: how high that is.
// Each: { x, up } (its middle), `side` (-1 left, 1 right, 0 on top), `layer` (0 the inner one), `row` from the ground or, on top, from the left.
export function wallPlaces({ l, r }, { thick = 1, tall = WALL, top = true } = {}) {
  const rows = rowsFor(tall), list = [];
  for (const side of [-1, 1]) for (let layer = 0; layer < thick; layer++) for (let k = 0; k < rows; k++)
    list.push({ side, layer, row: k, x: (side < 0 ? l - 1 : r + 1) + side * LONG * (layer + 0.5), up: HIGH * (k + 0.5) });
  if (top) for (let layer = 0; layer < thick; layer++) {
    const from = l - 1 - LONG * thick, wide = r - l + 2 + 2 * LONG * thick, n = Math.ceil(wide / LONG - 0.3);
    for (let k = 0; k < n; k++) list.push({ side: 0, layer, row: k, x: from + LONG / 2 + (wide - LONG) * k / (n - 1), up: HIGH * (rows + layer + 0.5) });
  }
  return list;
}

// Its pictures are gone (lost.js): they're painted again.
const STUFFING = ['#CBBFA8', '#FFFDF7'];
let era = 0;
keeps(() => { era++; });

// A wall of me's cushions at those places, standing where the bed does (ledge, x). Nothing of it is there yet. hits: what each one takes, 1 to 3.
//   blocks                 each: its place, `left` (hits it still takes; 0: gone), and whether it's `there`
//   put(g, b, from, how)   that one flies to its place, as in a bed; stands() all at once
//   boxOf(b)               where it is on screen: { l, r, t, b }
//   hit(b, n)              n hits for that one: true when that was its end
//   blast(x, y, reach, n)  the same for all within `reach` pixels of a point on screen; answers with those it ended
//   next(side)             the one that is next in the way to the bed from that side, the outermost first and the lower one of two; null: the way is open.
//                          `tall`: for one so high (from a side what is above it isn't in the way); `x`: on top, for one over that place on screen
//   packs({ to }), breaks()   as the bed's
export function makeWall(me, { ledge, x }, places, { hits = 1 } = {}) {
  const q0 = ledge.geom(), MS = 260, AFTER = 40;           // ms one takes into the pocket, and the next one starts after it
  const wall = { kind: 'playerwall', owner: null, by: me, ledge, dx: x - q0.x1, x, y: q0.y, going: null, get s() { return me.s; } };
  const at = () => { const q = wall.ledge.geom(); if (q) { wall.x = q.x1 + wall.dx; wall.y = q.y; } return wall; };
  wall.at = at;
  wall.blocks = places.map((p, n) => ({ ...cushion(me, n, p.x, p.up), ...p, left: hits, since: -Infinity, get there() { return this.t !== null && this.left > 0 && props.has(wall); } }));       // (one that is still flying as the wall goes flies on, but not into any wall)
  const all = () => (wall.going ? [] : wall.blocks.filter(b => b.there));             // (what is on its way into the pocket is no wall any more)
  const box = b => { const o = at(), s = me.s; return { l: o.x + (b.x - LONG / 2) * s, r: o.x + (b.x + LONG / 2) * s, t: o.y - (b.up + HIGH / 2) * s, b: o.y - (b.up - HIGH / 2) * s }; };
  wall.boxOf = box;
  wall.put = (g, b, from, how) => toss(g, b, from, how);
  wall.stands = () => { for (const b of wall.blocks) b.t = 1; };
  wall.takes = () => { const list = wall.blocks.map(box); return { l: Math.min(...list.map(q => q.l)), r: Math.max(...list.map(q => q.r)), t: Math.min(...list.map(q => q.t)), b: at().y }; };
  wall.hit = (b, n = 1) => {
    if (!b.there || wall.going) return false;
    b.left = Math.max(0, b.left - n); b.since = clockNow();
    if (b.left) { fluff(me, at, b.x, b.up, 2); return false; }
    const o = at();
    burst(me, { x: o.x + b.x * me.s, y: o.y - (b.up - HIGH / 2) * me.s });
    return true;
  };
  wall.blast = (px, py, reach, n = 1) => all().filter(b => { const q = box(b); return Math.hypot(px - clamp(px, q.l, q.r), py - clamp(py, q.t, q.b)) <= reach; }).filter(b => wall.hit(b, n));
  wall.next = (side, { tall = 16, x: px = at().x } = {}) => {
    const over = side ? b => b.up - HIGH / 2 < tall : b => { const q = box(b), gap = me.s / 2; return px >= q.l - gap && px <= q.r + gap; };
    return all().filter(b => b.side === side && over(b)).sort((a, b) => b.layer - a.layer || a.row - b.row)[0] ?? null;
  };
  wall.packs = ({ to = null } = {}) => {
    if (wall.going || !props.has(wall)) return;
    // (One that is still on its way to its place goes from where it is.)
    for (const b of all()) if (b.t < 1) { const q = whereIs(me, at, b); Object.assign(b, { dx: q.x - b.x, dup: q.up - b.up, turn: q.rot - b.rot }); }
    wall.going = { t0: clockNow(), to, list: all().reverse() };
  };
  // On its way into the pocket: how far each of those is that are still out ([it, 0..1]), and where.
  const packing = now => wall.going.list.map((b, i) => [b, clamp((now - wall.going.t0 - i * AFTER) / MS, 0, 1)]).filter(([b, k]) => b.there && k < 1);
  const onItsWay = (b, k) => {
    const s = me.s, h = wall.going.to?.(), e = easeInOut(k), x = wall.x + (b.x + b.dx) * s, y = wall.y - (b.up + b.dup - HIGH / 2) * s;
    return { x: h ? lerp(x, h.x, e) : x, y: h ? lerp(y, h.y, e) : y, size: 1 - 0.75 * e, rot: b.turn * (1 - e) + (h ? k * 4 : 0), flat: Math.round(h ? 0 : 4 * e) };
  };
  wall.breaks = () => {
    if (!props.has(wall)) return;
    at();
    const left = wall.going ? packing(clockNow()) : all().map(b => [b, 0]);
    // (Each from where it is just now; one that has got smaller on its way bursts there.)
    if (wall.going) for (const [b, k, q] of left.map(([b, k]) => [b, k, onItsWay(b, k)])) Object.assign(b, { t: 1, dx: (q.x - wall.x) / me.s - b.x, dup: (wall.y - q.y) / me.s + (HIGH - q.flat) / 2 * q.size - b.up, flat: k ? 2 : 0 });
    props.delete(wall);
    tumble(me, at, left.map(([b]) => b));
  };

  // How one lies there: hit, it gives and shakes for a moment, and it's the flatter the less it takes.
  const lean = (b, now) => { const t = now - b.since; return t < 320 ? 0.16 * Math.exp(-t / 90) * Math.sin(t / 22) : 0; };
  const flatOf = b => (b.left >= hits ? 0 : Math.min(3, Math.ceil(3 * (hits - b.left) / hits)));
  function one(b, now, ctx, ox, oy) {
    const s = me.s;
    drawBlock(me, ox + b.x * s, oy - (b.up - HIGH / 2) * s, { rot: lean(b, now), flat: flatOf(b), n: b.n, kind: b.kind, ctx });
    for (let k = flatOf(b); k > 0; k--) { ctx.fillStyle = STUFFING[k % 2]; ctx.fillRect(Math.round(ox + (b.x + [2, -3.5, 0][k - 1]) * s), Math.round(oy - (b.up + 2.5 - flatOf(b)) * s), Math.round(1.4 * s), Math.round(1.2 * s)); }   // (some of its stuffing)
  }
  // All that just lie there are one picture, painted again when one of them is another. A moving skin has none that stays: it's drawn as it is.
  let sheet = null, painted = '';
  function picture(rest, now) {
    const s = me.s, dpr = density(), key = [era, s, dpr, lookOf(me).key, me.evil ? 1 : 0, ...rest.map(b => `${b.n}:${b.left}:${blockKey(b.kind)}`)].join(), pad = 2;
    const l = Math.min(...wall.blocks.map(b => b.x)) - LONG / 2 - pad, r = Math.max(...wall.blocks.map(b => b.x)) + LONG / 2 + pad, top = Math.max(...wall.blocks.map(b => b.up)) + HIGH / 2 + pad;
    if (key !== painted) {
      sheet ??= document.createElement('canvas');
      sheet.width = Math.ceil((r - l) * s * dpr); sheet.height = Math.ceil((top + pad) * s * dpr);
      const ctx = sheet.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.imageSmoothingEnabled = false;
      for (const b of rest) one(b, now, ctx, -Math.round(l * s), Math.round(top * s));
      painted = key;
    }
    env.ctx.drawImage(sheet, Math.round(wall.x) - -Math.round(l * s), Math.round(wall.y) - Math.round(top * s), sheet.width / dpr, sheet.height / dpr);
  }
  // Its ground has to reach under those that are there (as long as there are none: under all of their places). What is gone needs none, nor what is on its way
  // into the pocket.
  function lost() {
    if (!wall.ledge.geom()) return true;
    const some = all(), xs = (some.length ? some : wall.blocks).map(b => b.x);
    return !wall.going && endsUnder(at(), { l: Math.min(...xs) - LONG / 2, r: Math.max(...xs) + LONG / 2 });
  }
  wall.draw = () => { if (lost()) wall.breaks(); };
  wall.drawFront = now => {
    if (!props.has(wall)) return;
    at();
    if (wall.going) {
      const left = packing(now);
      for (const [b, k] of left) { const q = onItsWay(b, k); drawBlock(me, q.x, q.y, { size: q.size, rot: q.rot, flat: q.flat, n: b.n, kind: b.kind }); }
      if (!left.length) props.delete(wall);
      return;
    }
    const moves = !!(me.look?.fx || me.look?.moves), loose = b => moves || b.t < 1 || now - b.since < 320, there = all(), rest = there.filter(b => !loose(b));
    if (rest.length) picture(rest, now);
    for (const b of there) if (loose(b)) { if (b.t < 1) drawCushion(me, at, b); else one(b, now, env.ctx, wall.x, wall.y); }
  };
  props.add(wall);
  return wall;
}
