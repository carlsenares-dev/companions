// What the little box "I'm not a robot" has about it (notaask, notagrid, notaword, notanap, notacross, notawatch): the ring that
// goes round in it while it thinks, its verdict, the label that comes out of its side as long as the words on it, and a small aerial
// in its head that nobody is supposed to see. Not an ability itself.

import { clockNow } from '../clock.js';
import { env, wait, animate, clamp, lerp, easeInOut, easeOut } from '../core.js';
import { pointOf } from '../companion.js';
import { baseOf } from '../travel.js';
import { FLOOR, castleLeft } from '../world.js';
import { props } from '../stage.js';
import { spoken } from '../speech.js';
import { drawText, textWidth, reach } from '../pixelfont.js';
import * as fx from '../particles.js';
import { letterColor } from './fire.js';
import { footing } from './footing.js';
import { goAlong } from './goalong.js';

export const RED = '#F0524B';
const INKS = { B: '#4A5274', G: '#2FC56D', C: '#D3D9EE', T: '#5B658C' };
// The color of its box, its tick, its label or the words on it, in what it wears.
export const inkOf = (me, k) => letterColor(me, k) || INKS[k];

// The top left corner of a square of its drawing, on screen, as it's drawn now.
const corner = (me, c, r) => { const q = pointOf(me, [c, r]); return { x: Math.round(q.x - me.s / 2), y: Math.round(q.y - me.s / 2) }; };
const boxes = (ctx, s, { x, y }) => (c, r, w, h, color) => { ctx.fillStyle = color; ctx.fillRect(x + c * s, y + r * s, w * s, h * s); };

// ---------- thinking, and what comes of it ----------
const DOTS = [[3, 0], [5, 1], [6, 3], [5, 5], [3, 6], [1, 5], [0, 3], [1, 1]], ROUND = 720;   // the ring's dots in the box, and how long a round takes (ms)

// The ring in its box; at(now): how many dots far it has come.
export function ringProp(me, at = null) {
  const t0 = clockNow(), o = { kind: 'notaring', owner: me, alpha: 1 };
  o.drawFront = now => {
    const ctx = env.ctx, a = ctx.globalAlpha, box = boxes(ctx, me.s, corner(me, 2, 2)), head = Math.floor(at ? at(now) : ((now - t0) / ROUND) * 8), color = inkOf(me, 'B');
    DOTS.forEach(([c, r], k) => { ctx.globalAlpha = a * (1 - 0.13 * ((((head - k) % 8) + 8) % 8)); box(c, r, 2, 2, color); });
    ctx.globalAlpha = a;
  };
  props.add(o);
  return o;
}
export async function think(g, ms) {
  const ring = ringProp(g.me);
  g.me.pose.variant = 'blank';
  try { await wait(ms, g); } finally { props.delete(ring); }
}
// A tick, in two strokes.
export async function yes(g) {
  const me = g.me, p = me.pose;
  p.variant = 'half'; await wait(80, g);
  p.variant = null;
  const q = corner(me, 12, 0);
  fx.star(q.x, q.y, 460);
}
// Or a cross, and it shakes its head, which is all of it.
export async function no(g, ms = 420) {
  const me = g.me, foot = me.anchor && footing(me);
  me.pose.variant = 'cross';
  if (!foot) { await wait(ms, g); return; }
  try { await animate(ms, g, t => foot.by(Math.round(Math.sin(t * Math.PI * 4) * 1.4 * (1 - t)) * me.s)); } finally { foot.by(0); }
}

// ---------- the aerial ----------
const HIGH = 5;
// It comes up out of the box behind its front: up 0 to 1; lit: whether its lamp is on (now => true or false).
export function aerial(me, lit = now => now % 520 < 260) {
  const o = { kind: 'aerial', redraw: () => me.sleeping && 'calm', owner: me, alpha: 1, up: 0, lit };
  o.draw = now => { if (o.up > 0) drawAerial(me, me.s, corner(me, 3, 1), o.up, o.lit(now)); };
  props.add(o);
  return o;
}
// ...at the corner q of the square it stands on, s: its scale.
export function drawAerial(me, s, q, up, on) {
  const ctx = env.ctx, h = Math.round(up * (HIGH + 2) * s), box = boxes(ctx, s, { x: q.x, y: q.y - h });
  ctx.save(); ctx.beginPath(); ctx.rect(q.x - 9 * s, q.y - 20 * s, 20 * s, 21 * s); ctx.clip();
  box(0, 2, 1, HIGH + 1, '#8A93B5');
  if (on) { const a = ctx.globalAlpha; ctx.globalAlpha = a * 0.28; box(-2, 0, 5, 3, RED); box(-1, -1, 3, 5, RED); ctx.globalAlpha = a; }
  box(-1, 1, 3, 1, on ? RED : '#8E3B47'); box(0, 0, 1, 3, on ? RED : '#8E3B47');
  if (on) box(0, 1, 1, 1, '#FFD9D2');
  ctx.restore();
}
export const raise = (g, o, ms = 300) => { const a = o.up; return animate(ms, g, t => { o.up = a + (1 - a) * (1 + 0.35 * Math.sin(t * Math.PI)) * easeOut(t); }); };
export async function duck(g, o, ms = 90) { const a = o.up; await animate(ms, g, t => { o.up = a * (1 - t); }); props.delete(o); }

// ---------- the label ----------
const SHORT = 5, PAD = 2, TALL = 5;      // how long it is as it's drawn, the room beside the words, and its height (its pixels)

// Its words, in the language in use. What stands in (brackets) can come off, and the rest is still a sentence.
const wordsNow = () => spoken("I'm (not) a robot").toUpperCase().split(/[()]/).map((t, k) => ({ t, loose: k % 2 === 1 }));

// Where each of them is on it at u pixels a dot (x, w and takes in dots), and from its left end, in its pixels: full (how long it is with
// all of them), lost (how much shorter without the loose ones), away (how far these roll, until the first lies just beyond what's left)
// and ends (where the last of them does then: some languages have two).
function layOut(me) {
  const s = me.s, u = Math.max(1, Math.round(s * 0.6)), parts = wordsNow();
  let at = 0;
  for (const q of parts) { q.x = at; q.w = textWidth(q.t) + 1; at += q.w; }
  // (Without it the others move up, and of the two spaces beside it one goes.)
  parts.forEach((q, k) => { q.takes = q.w + (/\s$/.test(parts[k - 1]?.t) && /^\s/.test(parts[k + 1]?.t) ? textWidth(' ') + 1 : 0); });
  const loose = parts.filter(q => q.loose), first = loose[0], last = loose.at(-1), full = Math.ceil(((at - 1) * u) / s) + 2 * PAD;
  const lost = Math.round((loose.reduce((sum, q) => sum + q.takes, 0) * u) / s);
  const away = full - lost + 1 + lost / 2 - PAD - ((first ? first.x + first.w / 2 : at / 2) * u) / s;
  return { u, parts, full, lost, away, ends: last ? PAD + ((last.x + last.w - 1) * u) / s + away : full };
}

// The label, over the one in its drawing. long: how far it reaches (its pixels). off: where the loose words are by now, from their
// places ({ x, y } in its pixels, rot), gap: how much of these is still kept open (1 to 0).
export function label(me) {
  const s = me.s, { u, parts, full, lost, away } = layOut(me), up = reach(parts.map(q => q.t).join('')).up;
  const o = { kind: 'notalabel', owner: me, alpha: 1, long: SHORT, full, lost, away, step: 0, gap: 1, off: { x: 0, y: 0, rot: 0 } };
  // The height of the words' middle when they're in their places.
  o.middle = () => corner(me, 12, 6).y + (TALL / 2) * s;
  o.drawFront = now => {
    const ctx = env.ctx, q = corner(me, 12, 6), w = Math.round(o.long * s), over = Math.max(0, up * u - 2 * s), ink = inkOf(me, 'T'), y = q.y + Math.floor((TALL * s - 5 * u) / 2);
    const legs = me.look.color('@legs', 0, 0, now), foot = me.y - me.jump, front = corner(me, 0, 0).x;
    ctx.fillStyle = inkOf(me, 'C'); ctx.fillRect(q.x, q.y - over, w, TALL * s + over);
    // Its legs: the hind ones go along with the end of it.
    ctx.fillStyle = legs;
    for (const [k, x] of [front + 2 * s, front + 8 * s, q.x + w - 5 * s, q.x + w - 2 * s].entries()) { const lift = o.step && k > 1 && Math.floor(o.step) % 2 === k % 2 ? 1 : 0; ctx.fillRect(x, foot - s, s, s * (1 - 0.5 * lift)); }
    ctx.save(); ctx.beginPath(); ctx.rect(q.x, -1e5, Math.max(0, w - s), 2e5); ctx.clip();
    let shut = 0;
    for (const part of parts) if (part.loose) shut += part.takes * u * (1 - o.gap); else drawText(ctx, part.t, q.x + PAD * s + part.x * u - shut, y, u, ink);
    ctx.restore();
    for (const part of parts) {
      if (!part.loose || (part.x + part.w) * u + PAD * s > w) continue;
      ctx.save();
      ctx.translate(Math.round(q.x + PAD * s + (part.x + (part.w - 1) / 2) * u + o.off.x * s), Math.round(y + 2.5 * u + o.off.y * s)); ctx.rotate(o.off.rot);
      drawText(ctx, part.t, -((part.w - 1) * u) / 2, -2.5 * u, u, ink);
      ctx.restore();
    }
  };
  props.add(o);
  me.pose.legs = 'none';
  return o;
}
// Out it comes, or in again: its hind legs run.
export async function pull(g, o, long, ms = 620) {
  const a = o.long;
  await animate(ms, g, t => { o.long = lerp(a, long, easeInOut(t)); o.step = 1 + t * ms / 55; });
  o.step = 0;
}
export const unroll = (g, o) => pull(g, o, o.full);
export async function rollUp(g, o, ms = 420) { await pull(g, o, SHORT, ms); putAway(g.me, o); }
export function putAway(me, o) { if (!o) return; props.delete(o); me.pose.legs = 'stand'; }

// How far to the right it needs room from its middle, with all of the label out and its loose words beyond it (its pixels).
export function outTo(me) {
  const { full, ends } = layOut(me);
  return 4 + Math.ceil(Math.max(full, ends)) + 2;
}

// ---------- room ----------
// Room for something from `left` to `right` of it (its pixels from its middle): on the screen, or also on what it stands on
// (`ground`). Where there's none it goes along to the nearest place that has it. False when there's no such place.
export async function roomFor(g, left, right, ground = false) {
  const me = g.me, s = me.s, base = me.anchor && baseOf(me.anchor), q = base?.geom();
  if (!q || q.at || base.kind === 'text') return false;
  const x2 = base === FLOOR ? Math.min(q.x2, castleLeft()) : q.x2;
  const lo = Math.max(q.x1 + (ground ? left : 9) * s, (left + 1) * s), hi = Math.min(x2 - (ground ? right : 9) * s, env.W - (right + 1) * s);
  if (lo > hi) return false;
  const x = clamp(me.x, lo, hi);
  if (Math.abs(x - me.x) > 1) await goAlong(g, base, x);
  return !!base.geom();
}
