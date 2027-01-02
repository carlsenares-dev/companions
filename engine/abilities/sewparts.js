// Needle, thread and what's sewn with them (Frankenstein's Monster): his arm and his leg when they've come off him, a
// needle with its thread, a seam across the screen, and a flower. For his moves (sewover, wrongstitch, patpat,
// learnswords). Not an ability itself.

import { env, clamp } from '../core.js';
import { props } from '../stage.js';
import { blit, linePx, square } from '../pixels.js';
import { inkAt } from '../ink.js';
import { evilLook } from '../skins.js';
import { drawTurned } from './weapons.js';

export const THREAD = '@T';                       // (lighter than his seams, so it shows on a dark screen too)
const STEEL = '#C9CED8', BRIGHT = '#FFFFFF';
export const lookOf = me => (me.evil ? evilLook(me.design, me.look) : me.look);

// ---------- his arm and his leg ----------
// Their squares, hanging down from the middle of their first row, and where they belong: the joint, from his feet (his
// pixels), as he stands facing you. The ones on the right of the screen come off (arms "artR", legs the second one).
const rows = (body, key, art) => art.flatMap((line, r) => [...line].flatMap((ch, c) => (ch === '.' ? [] : [square(c, r, '@' + ch, inkAt(body, key, c, r))])));
export const LIMBS = {
  arm: { at: [4.5, -4.5], w: 2, long: 3 },
  leg: { at: [2, -1.5], w: 3, long: 2 },
};
const pieceOf = ({ look, design }, what) => {
  const { body } = look.design || design;
  return what === 'arm' ? rows(body, 'armR', body.arms.artR) : rows(body, 'leg.1', body.legs.art[1]);
};

// A point of his body ([x, y] from his feet, his pixels) on screen, wherever he leans or hops.
export function onBody(me, [x, y]) {
  const cos = Math.cos(me.rot), sin = Math.sin(me.rot), s = me.s;
  return { x: me.x + (x * cos - y * sin) * s, y: me.y - me.jump + me.bob + (x * sin + y * cos) * s };
}
// A limb of his by itself: it lies at x, y (screen pixels from his feet, so that it goes along with him), turned by angle, or it's sewn on at `on` ([x, y] of his body).
export function limbProp(me, what, { flex = false } = {}) {
  const { w } = LIMBS[what], px = pieceOf(me, what), L = { kind: 'limb', owner: me, what, on: [...LIMBS[what].at], x: 0, y: 0, angle: 0, alpha: 1, drawFront(now) {
    const s = me.s, at = L.on ? onBody(me, L.on) : { x: me.x + L.x, y: me.y + L.y }, a = L.angle + (L.on ? me.rot : 0);
    const x = at.x - ((w - 1) / 2) * s * Math.cos(a), y = at.y - ((w - 1) / 2) * s * Math.sin(a);
    if (!flex || !L.bend) {
      drawTurned(px, x, y, s, a, lookOf(me), now);
      return;
    }
    const wrist = LIMBS[what].long - 1, cuff = px.filter(([, r]) => r < wrist);
    const hand = px.filter(([, r]) => r >= wrist).map(([c, r, ...ink]) => [c, r - wrist, ...ink]);
    drawTurned(cuff, x, y, s, a, lookOf(me), now);
    drawTurned(hand, x - Math.sin(a) * wrist * s, y + Math.cos(a) * wrist * s, s, a + L.bend, lookOf(me), now);
  } };
  props.add(L);
  return L;
}

// ---------- needle and thread ----------
// Its squares, pointing up from its eye.
const NEEDLE = [[0, 0, STEEL], [0, -1, STEEL], [0, -2, STEEL], [0, -3, BRIGHT], [0, -4, BRIGHT]];
export const drawNeedle = (me, x, y, angle, now, shade = null) =>
  drawTurned(shade ? NEEDLE.map(([c, r, color, ink]) => square(c, r, color === BRIGHT ? STEEL : shade, ink)) : NEEDLE, x, y, me.s, angle, lookOf(me), now);

// The thread from a to b (screen), hanging through by `slack` of his pixels.
export function drawThread(me, a, b, now, slack = 0, { unit = Math.max(1, Math.round(me.s / 2)), color = THREAD } = {}) {
  const u = unit, n = slack ? 8 : 1, look = lookOf(me);
  let from = a;
  for (let k = 1; k <= n; k++) {
    const t = k / n, to = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t + 4 * t * (1 - t) * slack * me.s };
    blit(linePx(0, 0, Math.round((to.x - from.x) / u), Math.round((to.y - from.y) / u), color), Math.round(from.x), Math.round(from.y), u, now, look);
    from = to;
  }
}
// A seam from a to b: big stitches across the way, from `t0` to `t1` (0..1) of it.
const EACH = 6;                                   // his pixels from one to the next
export function drawSeam(me, a, b, t0, t1, now) {
  const s = me.s, len = Math.hypot(b.x - a.x, b.y - a.y), n = Math.max(1, Math.floor(len / (EACH * s))), dir = Math.atan2(b.y - a.y, b.x - a.x), look = lookOf(me);
  for (let k = 0; k <= n; k++) {
    const t = (k + 0.5) / (n + 1);
    if (t < t0 || t > t1) continue;
    drawTurned([[0, -1, THREAD], [0, 0, THREAD], [0, 1, THREAD]], a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, s, dir + (k % 2 ? 0.6 : -0.6), look, now);
  }
}

// ---------- a flower ----------
const BLOOM = [[0, -5, '#FFFFFF'], [-1, -4, '#FFFFFF'], [1, -4, '#FFFFFF'], [0, -3, '#FFFFFF'], [0, -4, '#F2C335']], STALK = [[0, -2, '#6FA36B'], [0, -1, '#5C8C5A'], [0, 0, '#5C8C5A'], [1, -1, '#7DB87A']];
// `up` 0..1: how far it has grown out of what it stands on.
export function flowerProp(me, x, y, { shade, picture } = {}) {
  const px = picture ?? [...STALK, ...BLOOM.map(q => shade && q[1] === -3 ? [q[0], q[1], shade] : q)];
  const F = { kind: 'daisy', owner: me, x, y, up: 1, angle: 0, alpha: 1, drawFront(now) {
    const s = me.s, ctx = env.ctx, { x: X, y: Y } = F.at ? F.at() : F;
    if (F.up >= 1) { drawTurned(px, X, Y - s / 2, s, F.angle, null, now); return; }
    ctx.save();
    ctx.beginPath(); ctx.rect(X - 5 * s, Y - 12 * s, 10 * s, 12 * s); ctx.clip();
    blit(px, Math.round(X - s / 2), Math.round(Y - s + (1 - clamp(F.up, 0, 1)) * 6 * s), s, now, null);
    ctx.restore();
  } };
  props.add(F);
  return F;
}
