// A rainbow from one point to another over an arch, for any move that rides one, slides down it or only shows it. Not an ability itself.

import { env, lerp, clamp, hash } from '../core.js';
import { props } from '../stage.js';

// Its seven bands, from the outside (the top, where it's ridden) in.
export const BANDS = ['#F0524A', '#F8973A', '#FFD84A', '#5CCB6A', '#4AA8F0', '#6A6AE0', '#B06AE0'];

// The arch from a to b (screen points) over its top at height `top` (screen y): a quarter of an
// ellipse up from a, standing straight up there, to the top, and another down to b, straight down
// at its end. Both quarters are as wide for their height, so it's one even arch. As points spaced
// along it, each with how far along it is (len).
function archPath(a, b, top) {
  const h1 = Math.max(1, a.y - top), h2 = Math.max(1, b.y - top);
  const tx = a.x + (b.x - a.x) * h1 / (h1 + h2), r1 = tx - a.x, r2 = b.x - tx, N = 90, pts = [];
  for (let i = 0; i <= N; i++) { const k = (i / N) * Math.PI / 2; pts.push({ x: a.x + r1 * (1 - Math.cos(k)), y: a.y - h1 * Math.sin(k) }); }
  for (let i = 1; i <= N; i++) { const k = (i / N) * Math.PI / 2; pts.push({ x: tx + r2 * Math.sin(k), y: top + h2 * (1 - Math.cos(k)) }); }
  let len = 0;
  pts.forEach((p, i) => { if (i) len += Math.hypot(p.x - pts[i - 1].x, p.y - pts[i - 1].y); p.len = len; });
  return { pts, length: len, peak: pts[N].len };
}

// The rainbow from a to b, arching up to `top`, in pixels of size s: its outer edge is the arch (what
// gets ridden), its bands inside it (`bands`: its colors from the outside in, the seven of the
// rainbow unless given). Drawn from its start as far as `shown` of its length, and no longer from
// its start up to `gone` (0..1: it fades away from its start). at(u) is the point u along its outer
// edge (screen pixels from its start) and the way it slopes there.
export function rainbowProp(owner, a, b, top, s, bands = BANDS) {
  const path = archPath(a, b, top), { pts, length } = path, dir = Math.sign(b.x - a.x) || 1;
  const ox = Math.round(a.x), oy = Math.round(a.y);
  const at = u => {
    const k = clamp(u, 0, length);
    let i = 1;
    while (i < pts.length - 1 && pts[i].len < k) i++;
    const p0 = pts[i - 1], p1 = pts[i], f = (k - p0.len) / Math.max(1e-6, p1.len - p0.len);
    return { x: lerp(p0.x, p1.x, f), y: lerp(p0.y, p1.y, f), angle: Math.atan2(p1.y - p0.y, p1.x - p0.x) };
  };
  // Its cells on the pixel grid (lined up with its start), each with its band and how far along it
  // is: stepping along its edge and in across its bands, closer than a pixel apart.
  const cells = new Map();
  for (let u = 0; u <= length; u += 0.4 * s) {
    const p = at(u), nx = -dir * Math.sin(p.angle), ny = dir * Math.cos(p.angle);   // toward the inside
    for (let d = 0.2 * s; d < bands.length * s; d += 0.45 * s) {
      const c = Math.floor((p.x + nx * d - ox) / s), r = Math.floor((p.y + ny * d - oy) / s - 1e-6), key = c * 4096 + r;
      const old = cells.get(key);
      if (!old || d < old.d) cells.set(key, { c, r, d, band: Math.floor(d / s), u: u / length });
    }
  }
  const list = [...cells.values()];
  const bow = { kind: 'rainbow', owner, s, length, peak: path.peak, at, shown: 0, gone: 0, alpha: 1 };
  bow.draw = now => {
    const ctx = env.ctx, tw = Math.floor(now / 110);
    for (const [k, cell] of list.entries()) {
      if (cell.u > bow.shown || cell.u < bow.gone) continue;
      ctx.fillStyle = hash(k, tw, 5) < 0.01 ? '#FFFFFF' : bands[cell.band];   // (a twinkle here and there)
      ctx.fillRect(ox + cell.c * s, oy + cell.r * s, s, s);
    }
  };
  props.add(bow);
  return bow;
}

// Leaning with the slope it's on, not all the way (also the Unicorn galloping along one:
// rainbowgallop.js).
export const lean = (angle, dir) => clamp(0.45 * dir * Math.atan2(Math.sin(angle), Math.abs(Math.cos(angle))), -0.5, 0.5);
