// Red, green and blue light that mixes as light does (RGB): beams, spots and rings, drawn together in whole pixels. Wherever two
// of them lie over each other it's the color those two make (yellow, cyan, magenta), and where all three do it's white. In the
// colors of the look it wears, so with another skin they make others. Not an ability itself.
//
//   drawLight([beam(0, from, to, 1, 4), spot(1, at, 6)], s, look, now);
//
// Places are on the screen, sizes in pixels of size `s` (half as wide as a beam is, how far a spot reaches from its middle).
// Each is its soft edge, the light itself and a pale core. One row at a time: what lies there is written down pixel by pixel, a
// bit for each of the three, and every stretch of one color is painted as one rectangle.

import { env } from '../core.js';
import { lightColor } from './rgbbars.js';

// Light i (0 red, 1 green, 2 blue) from a to b, getting wider (or narrower) on the way.
export const beam = (i, a, b, wa, wb = wa) => ({ i, a, b, wa, wb });
// A round spot of it, or a ring: `hole`, how far from its middle there's nothing of it. plain: without a pale core.
export const spot = (i, { x, y }, r, hole = 0, plain = false) => ({ i, x, y, r, hole, plain });

// How much wider (or narrower) each layer is than it's asked for, and how strong it is with one, two and all three lights.
const LAYERS = [{ more: 1.6, alpha: [0, 0.2, 0.24, 0.3] }, { more: 0, alpha: [0, 0.82, 0.9, 0.95] }, { of: 0.42, pale: true, alpha: [0, 0.85, 0.9, 1] }];
const MOST = 4096;               // pixels in a row, the widest screen
const line = new Uint8Array(MOST);

// The corners of a beam in a layer, in pixels from the screen's corner, and the rows it's in. Null: there's nothing of it.
function cornersOf({ a, b, wa, wb }, s, { more = 0, of = 1 }) {
  const ax = a.x / s, ay = a.y / s, bx = b.x / s, by = b.y / s, long = Math.hypot(bx - ax, by - ay);
  if (long < 0.5) return null;
  const nx = -(by - ay) / long, ny = (bx - ax) / long, p = wa * of + more, q = wb * of + more;
  const at = [[ax + nx * p, ay + ny * p], [bx + nx * q, by + ny * q], [bx - nx * q, by - ny * q], [ax - nx * p, ay - ny * p]];
  const ys = at.map(([, y]) => y);
  return { at, top: Math.min(...ys), bottom: Math.max(...ys) };
}
function roundOf({ x, y, r, hole }, s, { more = 0, of = 1 }) {
  // (A ring's core runs along the middle of it.)
  const far = hole ? (r + hole) / 2 + ((r - hole) / 2) * of + more : r * of + more, near = hole ? Math.max(0, (r + hole) / 2 - ((r - hole) / 2) * of - more) : 0;
  return far < 0.5 ? null : { x: x / s, y: y / s, far, near, top: y / s - far, bottom: y / s + far };
}

// Writes light `bit` down from l to r in the row (a pixel counts when its middle is in there), and how far the row is used.
let first = 0, last = -1;
function write(l, r, bit, wide) {
  const from = Math.max(0, Math.ceil(l - 0.5)), to = Math.min(wide - 1, Math.floor(r - 0.5));
  for (let c = from; c <= to; c++) line[c] |= bit;
  if (from <= to) { first = Math.min(first, from); last = Math.max(last, to); }
}
function writeBeam({ at }, y, bit, wide) {
  let l = Infinity, r = -Infinity;
  for (let k = 0; k < 4; k++) {
    const p = at[k], q = at[(k + 1) % 4];
    if ((p[1] <= y) === (q[1] <= y)) continue;
    const x = p[0] + (q[0] - p[0]) * (y - p[1]) / (q[1] - p[1]);
    if (x < l) l = x;
    if (x > r) r = x;
  }
  if (r > l) write(l, r, bit, wide);
}
function writeRound({ x, y: cy, far, near }, y, bit, wide) {
  const d = y - cy;
  if (Math.abs(d) >= far) return;
  const out = Math.sqrt(far * far - d * d), hole = Math.abs(d) < near ? Math.sqrt(near * near - d * d) : 0;
  if (!hole) return write(x - out, x + out, bit, wide);
  write(x - out, x - hole, bit, wide);
  write(x + hole, x + out, bit, wide);
}

export function drawLight(shapes, s, look, now, alpha = 1) {
  if (!shapes.length || alpha <= 0) return;
  const { ctx, W, H } = env, base = ctx.globalAlpha, wide = Math.min(MOST, Math.ceil(W / s)), tall = Math.ceil(H / s);
  for (const layer of LAYERS) {
    const its = shapes.map(q => { const its = q.plain && layer.pale ? null : (q.b ? cornersOf : roundOf)(q, s, layer); return its && Object.assign(its, { bit: 1 << q.i }); }).filter(Boolean);
    if (!its.length) continue;
    const colors = Array.from({ length: 8 }, (_, lights) => (lights ? lightColor(look, lights, now, layer.pale) : null)), strong = [0, 1, 1, 2, 1, 2, 2, 3].map(n => layer.alpha[n] * alpha * base);
    const end = Math.min(tall, Math.ceil(Math.max(...its.map(q => q.bottom))));
    for (let row = Math.max(0, Math.floor(Math.min(...its.map(q => q.top)))); row < end; row++) {
      const y = row + 0.5;
      first = wide; last = -1;
      for (const q of its) if (y > q.top && y < q.bottom) (q.at ? writeBeam : writeRound)(q, y, q.bit, wide);
      for (let c = first; c <= last;) {
        const lights = line[c], from = c;
        while (c <= last && line[c] === lights) line[c++] = 0;
        if (!lights) continue;
        ctx.globalAlpha = strong[lights];
        ctx.fillStyle = colors[lights];
        ctx.fillRect(from * s, row * s, (c - from) * s, s);
      }
    }
  }
  ctx.globalAlpha = base;
}
