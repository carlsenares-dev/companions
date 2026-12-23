// What a disk does with its shutter (Clack), for its moves (savepoint, clickclack, finalfinal, bindit): it slides it
// open and lets it snap shut; it takes something in, square by square; and it puts somebody back where they were,
// line by line, as things used to load. Not an ability itself.

import { clockNow } from '../clock.js';
import { env, wait, clamp, lerp, hash, rand } from '../core.js';
import { spotPoint } from '../companion.js';
import { colorOf } from '../pixels.js';
import { evilLook } from '../skins.js';
import { arrive, baseOf } from '../travel.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { drawCopy } from './superposition.js';

// Its shutter, 0 (shut) to 3 (open).
export const shutter = (me, n) => { me.pose.variant = n ? `open${n}` : null; };
export async function openUp(g, ms = 150) { for (const n of [1, 2, 3]) { shutter(g.me, n); await wait(ms / 3, g); } }
export async function snapShut(g) {
  const me = g.me, s = me.s, p = mouthOf(me);
  shutter(me, 1); await wait(40, g);
  shutter(me, 0);
  for (const d of [-1, 1]) fx.emit({ kind: 'square', x: p.x + d * s, y: p.y, vx: d * 9 * s, vy: -5 * s, g: 30 * s, life: 220, size: 0.5, color: '#F2F5F9', shrink: true });
  await wait(70, g);
}
// The middle of the hole behind its shutter, where everything goes in and out.
export const mouthOf = me => ({ x: me.x - 2.5 * me.s, y: me.y - me.jump - 2.5 * me.s });

// The colors of someone as they're drawn now: every `step`th square, [x, y, color], from the top down.
export function squaresOf(o, step = 3) {
  const look = o.evil ? evilLook(o.design, o.look) : o.look, now = clockNow(), s = o.s, all = o.rig?.px ?? [];
  return all.filter((q, i) => i % step === 0).map(([c, r, tag, ink]) => [o.x + c * s, o.y - o.jump + r * s, colorOf(tag, c, r, now, look, ink)])
    .filter(q => !(q[2].length === 9 && q[2].endsWith('00'))).sort((a, b) => a[1] - b[1]);
}
// Squares that fly into its hole one after the other, over ms: a prop, gone by itself when they're all in.
export function takeIn(me, squares, ms) {
  const t0 = clockNow(), one = 380, n = squares.length, u = me.s;
  const prop = { kind: 'diskstream', owner: me, drawFront(now) {
    const ctx = env.ctx, to = mouthOf(me), t = now - t0;
    if (t > ms + one) { props.delete(prop); return; }
    squares.forEach(([x, y, color], i) => {
      const k = clamp((t - (i / n) * ms) / one, 0, 1);
      if (k <= 0 || k >= 1) return;
      const e = k * k, size = Math.max(1, Math.round(u * (1 - 0.45 * k)));
      ctx.fillStyle = color;
      ctx.fillRect(Math.round(lerp(x, to.x, e)), Math.round(lerp(y, to.y, e) - Math.sin(k * Math.PI) * (3 + 5 * hash(i, 3, 5)) * u), size, size);
    });
  } };
  props.add(prop);
  return prop;
}

// Four corners round someone: this is what's being saved. `on` 0..1, how far they've come in. `stay`: where they
// were, two small marks on the ground after that.
export function corners(me, at) {
  const prop = { kind: 'diskcorners', owner: me, on: 0, stay: false, done: () => props.delete(prop),
    draw() { if (prop.stay) paint(true); }, drawFront() { if (!prop.stay) paint(false); } };
  function paint(low) {
    const q = at(), ctx = env.ctx, s = me.s;
    if (!q || prop.on <= 0) return;
    const out = (1 - prop.on) * 8 * s, l = q.x - q.w / 2 - 2 * s - out, r = q.x + q.w / 2 + 2 * s + out, t = q.y - q.h - 2 * s - out, b = q.y + (low ? 0 : out);
    ctx.fillStyle = me.look.color('@O', 0, 0, clockNow());
    ctx.globalAlpha = low ? 0.75 : Math.min(1, prop.on * 1.5);
    for (const [x, dx] of [[l, 1], [r - s, -1]]) for (const [y, dy] of low ? [[b - s, -1]] : [[t, 1], [b - s, -1]]) {
      ctx.fillRect(Math.round(dx > 0 ? x : x - 2 * s), Math.round(y), 3 * s, s);
      ctx.fillRect(Math.round(x), Math.round(dy > 0 ? y : y - (low ? 1 : 2) * s), s, (low ? 2 : 3) * s);
    }
    ctx.globalAlpha = 1;
  }
  props.add(prop);
  return prop;
}

// Where someone stands now, to come back to: a spot, or null when that's nowhere.
export function savedSpot(o) {
  const base = o.anchor && baseOf(o.anchor), q = base?.geom();
  return q && !q.at ? { ledge: base, dx: o.x - q.x1, rest: 'stand' } : null;
}
// Loading `o` there, from wherever it is: line by line it's gone here and there again. Halfway it counts as being
// there, so it can always be grabbed where most of it shows. each(line) as every line comes. False when the place is
// gone.
const LINES = 8;
export async function load(g, o, spot, { ms = 640, each = () => {} } = {}) {
  if (!spotPoint(o, spot)) return false;
  const here = () => ({ x: o.x, y: o.y - o.jump, rot: o.rot }), h = Math.max(6, Math.ceil((o.bbox ? here().y - o.bbox.t : 14 * o.s) / o.s) + 1);
  let left = null;                         // where it was, once it counts as being there
  const prop = { kind: 'diskload', owner: o, k: 0, drawFront(now) {
    const to = spotPoint(o, spot), s = o.s;
    if (!to) return;
    hide();
    const from = left || here(), rows = Math.round(prop.k * h);
    // The part above the line there, the line itself still finding its place, the rest here.
    band(now, to, h, 0, rows - 2, 0, s);
    if (prop.k < 1) band(now, to, h, Math.max(0, rows - 2), rows, Math.round(hash(rows, 5, 9) * 6 - 3) * s, s);
    band(now, from, h, rows, h + 2, 0, s);
  } };
  const band = (now, at, h, a, b, dx, s) => {
    if (b <= a) return;
    const ctx = env.ctx, y = Math.round(at.y) - (h - a) * s;
    ctx.save(); ctx.beginPath(); ctx.rect(-1e5, y, 2e5, (b - a) * s); ctx.clip();
    if (at.rot) {                          // (it lies on its side: turned round its middle, as it was)
      const cx = at.x + s / 2, cy = at.y - o.shape.bh * s / 2;
      ctx.translate(cx, cy); ctx.rotate(at.rot); ctx.translate(-cx, -cy);
    }
    o.tint = light;
    drawCopy(o, now, { x: at.x + dx, y: at.y });
    o.tint = unseen;
    ctx.restore();
  };
  let light = null;
  const unseen = c => (props.has(prop) ? '#00000000' : c), hide = () => { if (o.tint !== unseen) { light = o.tint; o.tint = unseen; } };
  props.add(prop);
  hide();
  try {
    for (let n = 1; n <= LINES; n++) {
      prop.k = n / LINES;
      if (n === LINES / 2) {
        if (!spotPoint(o, spot)) return false;
        left = here();
        arrive(o, spot);
        o.rot = 0;
      }
      each(n);
      await wait(ms / LINES + rand(-20, 20), g);
    }
    return !!spotPoint(o, spot);
  } finally { props.delete(prop); if (o.tint === unseen) o.tint = null; }
}
