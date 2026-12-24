// A nest of soft stuff heaped up for a nap: wood shavings for a hamster to burrow into, autumn
// leaves for a hedgehog to curl up in. Not an ability itself: what their naps share.
//
// The heap is a low mound w of the sleeper's pixels wide and h high, of little bits in its colors,
// ragged on top with a bit sticking up here and there: a back part behind the sleeper (a little
// higher, a shade darker) and a front part in front of it, so it lies in the heap. It heaps up from
// nothing (p.grown, 0 to 1) and rises and falls a little with the sleeper's breath (p.breath, 0 to 1).

import { env, rand, hash } from '../core.js';
import { mixHex } from '../color.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';

export const SHAVINGS = ['#F4E4C1', '#E8CF9C', '#FBF2DD', '#D8BB86', '#FFF8EA'];
export const LEAVES = ['#E8902E', '#C8582A', '#F2B441', '#A8452A', '#D9A23A', '#B8742E'];

// The heap on `ledge` at x (its middle), w x h of the sleeper's pixels at scale s.
export function nestProp(owner, colors, { ledge, x, w, h, s }) {
  const q = ledge.geom(), seed = Math.floor(rand(0, 9999));
  const p = { kind: 'nest', redraw: () => owner.sleeping && 'calm', owner, ledge, dx: x - q.x1, x, y: q.y, s, w, h, grown: 0, breath: 0 };
  const dark = colors.map(c => mixHex(c, 0.8));
  p.draw = () => heap(p, dark, p.h + 1.5, p.w - 2, seed + 7);   // behind the sleeper
  p.drawFront = () => heap(p, colors, p.h, p.w, seed);
  props.add(p);
  return p;
}

function heap(p, colors, H, W, seed) {
  const ctx = env.ctx, s = p.s, X = Math.round(p.x), Y = Math.round(p.y), half = W / 2;
  const tall = H * p.grown * (1 + 0.06 * p.breath);
  for (let c = -Math.ceil(half); c < Math.ceil(half); c++) {
    const u = (c + 0.5) / half;
    if (Math.abs(u) >= 1) continue;
    const n = Math.round(tall * Math.sqrt(1 - u * u));
    for (let r = 0; r < n + 1; r++) {
      const k = hash(c, r, seed);
      if ((r === n - 1 && k < 0.25) || (r === n && k > 0.2)) continue;   // ragged on top, a bit sticking up
      ctx.fillStyle = colors[Math.floor(hash(c, r, seed + 1) * colors.length)];
      ctx.fillRect(X + c * s, Y - (r + 1) * s, s, s);
    }
  }
}

// Bits of it flying up (heaping it up, burrowing in, shaking it off).
export function flurry(p, colors, n = 8, x = p.x) {
  for (let i = 0; i < n; i++) {
    fx.emit({ kind: 'square', x: x + rand(-p.w / 3, p.w / 3) * p.s, y: p.y - rand(1, p.h) * p.s, vx: rand(-12, 12) * p.s, vy: -rand(8, 16) * p.s,
      g: 50 * p.s, life: rand(380, 620), size: rand(0.45, 0.7), color: colors[i % colors.length], fade: 1 });
  }
}
