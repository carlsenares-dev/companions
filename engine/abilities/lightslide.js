// Sliding down a string of Christmas lights, like down a banister: the elf pulls out a coil of
// lights and flings one end down to where it's going, the string unrolling through the air with its
// bulbs dark; it hops on and slides down sitting on the wire, arms up, faster and faster, every
// bulb lighting up as it passes (red, green, blue, gold and pink), its bell jingling. At the bottom
// it hops off, the whole string twinkles a moment and fades away. Only down: going up it takes its
// candy cane (pogo.js), and so it does when it falls with nothing under it.
//
// lightsProp() is the string itself, for its decorating too (stringlights.js).

import { env, wait, animate, lerp, clamp, rand, easeOut, hash, onPixel } from '../core.js';
import { spotPoint, spotScale, setShape, pulse } from '../companion.js';
import { baseOf } from '../travel.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { pogoTo } from './pogo.js';
import { jump } from './jump.js';
import { jingle } from './jingle.js';

const WIRE = ['#1E5A30', '#14401F'];
// Each bulb's color lit, and dark.
export const BULBS = [['#FF4A4A', '#7A2A2A'], ['#4ADE6A', '#24663A'], ['#4AA0FF', '#2A4C7A'], ['#FFD84A', '#7A6828'], ['#FF8AD8', '#7A3F66']];
const STEP = 4;                  // between two bulbs (its pixels)
const SMALL_DROP = 24;           // a fall shorter than this (its pixels) it just jumps down

// A point of a quadratic curve.
const q = (a, c, b, t) => ({ x: (1 - t) * (1 - t) * a.x + 2 * (1 - t) * t * c.x + t * t * b.x, y: (1 - t) * (1 - t) * a.y + 2 * (1 - t) * t * c.y + t * t * b.y });

// A string of lights from a to b (screen points) sagging between them (`sag` of the distance, never
// below the lower end; or a swag `droop` of its pixels deep), in pixels of size s, behind everyone (or
// in front: front), its bulbs hanging under the wire (or standing up from it, laid on the ground: up).
// Strung on a surface (ledge), it moves with it. It's drawn as far as `shown` of its length (0..1);
// each of its `bulbs` ({ u: how far along, color }) is dark until it's `lit`, and `chase` makes the
// lit ones blink in turn. Its length is `length` (screen pixels); at(u) is the point u along it as
// strung, with the slope there (`angle`), and shift() how far its surface has moved since.
export function lightsProp(owner, a, b, s, { sag = 0.1, droop = null, up = false, front = false, ledge = null } = {}) {
  const span = Math.hypot(b.x - a.x, b.y - a.y), mid = (a.y + b.y) / 2;
  const ctrl = { x: (a.x + b.x) / 2, y: droop !== null ? mid + 2 * droop * s : Math.min(Math.max(a.y, b.y), mid + sag * span) };
  const pts = [a], lens = [0];
  for (let i = 1; i <= 80; i++) { const p = q(a, ctrl, b, i / 80); lens.push(lens[i - 1] + Math.hypot(p.x - pts[i - 1].x, p.y - pts[i - 1].y)); pts.push(p); }
  const length = lens[80];
  const at = u => {
    const k = clamp(u, 0, length);
    let i = 1;
    while (i < 80 && lens[i] < k) i++;
    const f = (k - lens[i - 1]) / Math.max(1e-6, lens[i] - lens[i - 1]), p0 = pts[i - 1], p1 = pts[i];
    return { x: lerp(p0.x, p1.x, f), y: lerp(p0.y, p1.y, f), angle: Math.atan2(p1.y - p0.y, p1.x - p0.x) };
  };
  const bulbs = [];
  for (let u = 2 * s, i = 0; u < length - s; u += STEP * s, i++) bulbs.push({ u, color: BULBS[i % BULBS.length], lit: 0 });
  const q0 = ledge?.geom();
  const shift = () => { const g = q0 && ledge.geom(); return g ? { x: g.x1 - q0.x1, y: g.y - q0.y } : { x: 0, y: 0 }; };
  const L = { kind: 'lights', owner, s, length, at, shift, bulbs, shown: 1, alpha: 1, chase: 0, a, b };
  const paint = now => {
    if (L.shown <= 0) return;
    const ctx = env.ctx, upto = L.shown * length, base = ctx.globalAlpha, moved = shift();
    ctx.save();
    ctx.translate(Math.round(moved.x), Math.round(moved.y));
    // The wire: a square for every pixel along it.
    let last = null;
    for (let u = 0; u <= upto; u += s * 0.7) {
      const p = at(u), x = Math.round(p.x / s) * s, y = Math.round(p.y / s) * s;
      if (last && last.x === x && last.y === y) continue;
      last = { x, y };
      ctx.fillStyle = WIRE[Math.round(u / s) % 3 === 0 ? 1 : 0];
      ctx.fillRect(onPixel(x - s / 2), onPixel(y - s / 2), s, s);
    }
    // The bulbs hang under it (or stand up from it): a socket and the bulb, glowing when lit. row(k):
    // the top of the k-th row out from the wire.
    for (const [i, bulb] of bulbs.entries()) {
      if (bulb.u > upto) break;
      const p = at(bulb.u), x = onPixel(Math.round(p.x / s) * s - s / 2), Y = Math.round(p.y / s) * s;
      const row = k => onPixel(up ? Y - s / 2 - k * s : Y + s / 2 + (k - 1) * s);
      const on = bulb.lit && (!L.chase || (Math.floor(now / 140) + i) % 3 !== 0);
      const twinkle = on && hash(i, Math.floor(now / 260), 7) < 0.12;
      if (on) {                                            // a soft glow round it
        ctx.globalAlpha = base * 0.3; ctx.fillStyle = bulb.color[0];
        ctx.fillRect(x - s, row(3), s, s); ctx.fillRect(x + s, row(3), s, s); ctx.fillRect(x, row(4), s, s);
        ctx.globalAlpha = base;
      }
      ctx.fillStyle = WIRE[1]; ctx.fillRect(x, row(1), s, s);
      ctx.fillStyle = on ? (twinkle ? '#FFFFFF' : bulb.color[0]) : bulb.color[1];
      ctx.fillRect(x, Math.min(row(2), row(3)), s, 2 * s);
      if (on && !twinkle) { ctx.fillStyle = '#FFFFFF'; ctx.globalAlpha = base * 0.45; ctx.fillRect(x, Math.min(row(2), row(3)), s, s); ctx.globalAlpha = base; }
    }
    // Its end, leading the way as it unrolls: a little plug.
    if (L.shown < 1) { const p = at(upto); ctx.fillStyle = '#C9D1DA'; ctx.fillRect(Math.round(p.x - s / 2), Math.round(p.y - s / 2), s, s); }
    ctx.restore();
  };
  if (front) L.drawFront = paint; else L.draw = paint;
  props.add(L);
  return L;
}

// The bulbs it has passed light up, each with a little flash.
function lightUpTo(L, u) {
  for (const bulb of L.bulbs) {
    if (bulb.lit || bulb.u > u + L.s) continue;
    bulb.lit = 1;
    const p = L.at(bulb.u);
    fx.emit({ kind: 'square', x: p.x, y: p.y + 2.5 * L.s, vx: rand(-3, 3) * L.s, vy: rand(-4, 2) * L.s, life: 300, size: 0.6, color: '#FFFFFF', fade: 0.9 });
  }
}

// Down the string from where it stands to `spot`.
async function slide(spot, g) {
  const me = g.me, p = me.pose, s = me.s;
  let end = spotPoint(me, spot);
  if (!end) return;
  const dir = Math.abs(end.x - me.x) > s ? Math.sign(end.x - me.x) : me.x > env.W / 2 ? -1 : 1;
  const top = { x: me.x - dir * 3 * s, y: me.y }, bottom = { x: end.x + dir * 10 * s, y: end.y };
  let L = null;
  try {
    // A coil of lights in its hand, a swing, and it flings the end down there.
    setShape(me, 'normal', 'front');
    Object.assign(p, { eyes: dir > 0 ? 'right' : 'left', ['arm' + (dir > 0 ? 'R' : 'L')]: 'up' });
    await wait(280, g);
    L = lightsProp(me, top, bottom, s, { sag: 0.08 });
    L.shown = 0;
    p['arm' + (dir > 0 ? 'R' : 'L')] = 'hold';
    await animate(clamp(L.length / s * 5, 380, 820), g, t => { L.shown = easeOut(t); });
    fx.burst(bottom.x, bottom.y, s, ['#E9E2D8', '#D8CFC2'], 6, 5, 0, 320);
    await wait(200, g);
    // On it hops, side-on, and sits on the wire.
    p.armL = p.armR = 'side';
    setShape(me, 'side', 'side', dir);
    const u0 = Math.min(L.length * 0.5, 4 * s), on = L.at(u0), x0 = me.x, y0 = me.y;
    await animate(260, g, t => { me.x = lerp(x0, on.x, t); me.y = lerp(y0, on.y, t); me.jump = Math.sin(Math.PI * t) * 4 * s; });
    me.jump = 0;
    Object.assign(p, { sit: true, armL: 'up', armR: 'up', variant: 'cheer' });
    me.rotAround = 'feet';
    pulse(me, 'sideSquash');
    // Wheee: down it goes, faster and faster, the bulbs lighting up behind it.
    let stop = L.length;                                     // (where it's closest to the spot)
    for (let u = u0, best = Infinity; u < L.length; u += s / 2) { const d = Math.hypot(L.at(u).x - end.x, L.at(u).y - end.y); if (d < best) { best = d; stop = u; } }
    const ms = clamp((stop - u0) / s * 13, 900, 2400);
    let ring = 0;
    await animate(ms, g, t => {
      const k = t < 0.75 ? 0.8 * (t / 0.75) ** 2 : 0.8 + 0.2 * easeOut((t - 0.75) / 0.25);
      const u = lerp(u0, stop, k), at = L.at(u);
      me.x = at.x; me.y = at.y;
      me.rot = clamp(0.35 * dir * Math.atan2(Math.sin(at.angle), Math.abs(Math.cos(at.angle))), -0.35, 0.35);   // leaning with the slope
      lightUpTo(L, u);
      if (t > ring) { ring = t + rand(0.3, 0.45); jingle(me); }
    });
    // Off it hops, onto the spot.
    end = spotPoint(me, spot) || end;
    const x1 = me.x, y1 = me.y, r1 = me.rot;
    Object.assign(p, { sit: false, armL: 'side', armR: 'side' });
    await animate(240, g, t => { me.x = lerp(x1, end.x, t); me.y = lerp(y1, end.y, t); me.jump = Math.sin(Math.PI * t) * 3 * s; me.rot = r1 * (1 - t); me.s = Math.round(lerp(s, spotScale(me, spot), t)); });
    Object.assign(me, { jump: 0, rot: 0 });
    pulse(me, 'sideSquash');
    lightUpTo(L, L.length);
    // The whole string twinkles a moment, and fades away.
    p.variant = null;
    p.eyes = dir > 0 ? 'left' : 'right';
    setShape(me, 'normal', 'front');
    L.chase = 1;
    await wait(700, g);
    await animate(450, g, t => { L.alpha = 1 - t; });
  } finally {
    if (L) props.delete(L);
    Object.assign(p, { sit: false, variant: null, armL: 'side', armR: 'side', eyes: 'center' });
    Object.assign(me, { rot: 0, jump: 0 });
  }
}

export default {
  label: 'Light slide',
  size: 'big',
  down: true,
  async travel(spot, g, from) {
    const me = g.me, start = from || (me.anchor ? baseOf(me.anchor) : null);
    if (!spotPoint(me, spot)) return;
    // Falling with nothing under it: the candy cane instead (a little drop it just takes).
    if (!start?.geom()) {
      const to = () => spotPoint(me, spot), toScale = spotScale(me, spot), at = to();
      if (at && at.y - me.y < SMALL_DROP * me.s) await jump(g, to, { toScale, crouch: 0, fist: false });
      else await pogoTo(g, to, { toScale, grounded: false });
      return;
    }
    await slide(spot, g);
  },
};
