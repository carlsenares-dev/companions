// Gold, King Midas's: the colors of gold, anything turned to gold (a color, a companion's tint, a
// pest made a little gold statue of itself), the bright "ting" of his touch and glints of gold.
// Used by his touch, his apple, his coins and the river Pactolus. Not an ability itself.

import { clockNow } from '../clock.js';
import { env, density, rand, pick } from '../core.js';
import { props } from '../stage.js';
import { ramp, lightness, hexToRgb, rgbToHex } from '../color.js';
import { readBack } from '../readback.js';
import * as fx from '../particles.js';

// Dark to light, as the shared Gold skin has them; and the sparks that fly off it.
export const GOLD = ['#3A2A06', '#A97D18', '#D9A92E', '#F0CE68', '#FFF8E1'];
export const SPARKS = ['#FFFFFF', '#FFF1A0', '#FFD23F', '#F0CE68'];
const RAMP = ramp(GOLD), turned = new Map();

// A color turned to gold, as light or dark as it was (and as see-through). The darkest stay a
// warm mid gold, so a whole drawing turned reads as gold, not as brown.
export function gilded(c) {
  if (c[0] !== '#') return GOLD[2];
  let g = turned.get(c);
  if (!g) {
    g = RAMP.at(0.42 + 0.58 * lightness(c.slice(0, 7))) + (c.length === 9 ? c.slice(7) : '');
    if (turned.size > 4000) turned.clear();
    turned.set(c, g);
  }
  return g;
}

// Glints of gold around (x, y): a twinkle and a few sparks (n), `spread` screen-size pixels about.
export function glints(x, y, s, n = 5, spread = 3) {
  fx.star(x, y, 420);
  for (let k = 0; k < n; k++) fx.emit({ kind: 'square', x: x + rand(-spread, spread) * s, y: y + rand(-spread, spread) * s, vx: rand(-4, 4) * s, vy: rand(-6, 1) * s,
    life: rand(300, 520), size: rand(0.4, 0.7), color: pick(SPARKS), shrink: true, fade: 0.95 });
}

// The moment something turns to gold at (x, y): a bright ring of sparks and a twinkle.
export function ting(x, y, s) {
  fx.burst(x, y, s, SPARKS, 12, 10, 0, 380);
  fx.star(x, y - s, 560);
}

// A pest made a little gold statue of itself, just as it's drawn now (every pixel turned to gold,
// still as a statue), drawn in front of everyone with its feet at (statue.x, statue.y): move it to
// carry it off. `gold` (0..1) fades it in over the pest, which can then go; `scale` shrinks it
// (into a pocket). It glints now and then. The snapshot covers SNAP of the pest's pixels around
// its feet, more than any pest needs.
const SNAP = { l: -8, r: 8, t: -11, b: 3 };
export function statueOf(owner, mite) {
  const s = mite.s, dpr = density();
  const left = Math.round(mite.x + SNAP.l * s), top = Math.round(mite.y + SNAP.t * s), w = (SNAP.r - SNAP.l) * s, h = (SNAP.b - SNAP.t) * s;
  const cv = document.createElement('canvas');
  cv.width = Math.ceil(w * dpr); cv.height = Math.ceil(h * dpr);
  const cx = cv.getContext('2d'), ctx = env.ctx;
  cx.setTransform(dpr, 0, 0, dpr, -left * dpr, -top * dpr);
  env.ctx = cx;
  try { mite.draw(clockNow()); } finally { env.ctx = ctx; }
  const img = readBack(cv), d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue;
    const [r, g, b] = hexToRgb(gilded(rgbToHex([d[i], d[i + 1], d[i + 2]])));
    d[i] = r; d[i + 1] = g; d[i + 2] = b;
  }
  cx.putImageData(img, 0, 0);
  const ox = left - mite.x, oy = top - mite.y;
  const st = { kind: 'goldStatue', owner, x: mite.x, y: mite.y, s, gold: 0, scale: 1, alpha: 1, nextGlint: 0 };
  st.drawFront = now => {
    if (st.gold <= 0 || st.scale <= 0) return;
    const c = env.ctx, a = c.globalAlpha;
    c.save();
    c.globalAlpha = a * st.gold;
    c.imageSmoothingEnabled = false;
    c.translate(Math.round(st.x), Math.round(st.y));
    c.scale(st.scale, st.scale);
    c.drawImage(cv, ox, oy, w, h);
    c.restore();
    if (st.gold >= 1 && now > st.nextGlint) {
      st.nextGlint = now + rand(500, 1100);
      fx.star(st.x + rand(-2, 2) * s * st.scale, st.y - rand(1, 4) * s * st.scale, 380);
    }
  };
  props.add(st);
  return st;
}
