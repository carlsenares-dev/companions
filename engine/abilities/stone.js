// Turning to stone, the Gorgon's power: Athena's shield with Medusa's head on it (gorgonstare.js)
// and Medusa's own eyes (stonegaze.js). The stare is pale green light reaching out from the eyes;
// grey stone grows up over a pest from the ground, cracks, and crumbles to rubble; a companion
// turns grey all over for a moment (its tint), and shakes it off in a shower of chips. Not an
// ability itself.

import { env, rand, pick, hash } from '../core.js';
import { props } from '../stage.js';
import { blendHex, lightness } from '../color.js';
import * as fx from '../particles.js';

export const GLARE = ['#FFFFFF', '#E6FFB8', '#B6F25A', '#6CC93A'];
export const STONE = ['#4A4642', '#6E6862', '#8F8880', '#B3ACA2', '#D2CCC2'];
export const CHIPS = ['#8F8880', '#B3ACA2', '#6E6862', '#D2CCC2'];

// A color turned to stone: grey, as light or dark as it was (lightness is 0..1).
export const stoned = c => (c[0] === '#' ? blendHex(STONE[0], STONE[4], Math.min(1, lightness(c.slice(0, 7)))) : STONE[2]);

// Beams of light from points (from(): a list of { x, y }) to a point (to()), drawn in front of
// everyone: `reach` 0..1 of the way there, flickering.
export function beams(me, from, to) {
  const prop = { kind: 'beam', owner: me, alpha: 1, reach: 0 };
  prop.drawFront = now => {
    const ctx = env.ctx, s = me.s, b = to();
    for (const [i, a] of from().entries()) {
      const dx = b.x - a.x, dy = b.y - a.y, n = Math.max(1, Math.round(Math.hypot(dx, dy) / s));
      for (let k = 0; k <= n * prop.reach; k++) {
        const t = k / n, h = hash(k, i, Math.floor(now / 70));
        ctx.fillStyle = GLARE[h < 0.2 ? 0 : h < 0.6 ? 1 : 2];
        ctx.fillRect(Math.round(a.x + dx * t - s / 2), Math.round(a.y + dy * t - s / 2), s, s);
      }
    }
  };
  props.add(prop);
  return prop;
}

// Stone growing up over a pest from the ground: a rough grey lump `w` by `h` of its pixels, up to
// `level` 0..1 of its height, cracked once `cracked`.
export function crust(mite, ground) {
  const s = mite.s, w = 9, h = 7, seed = Math.floor(rand(0, 1e6));
  const prop = { kind: 'stone', owner: mite, alpha: 1, level: 0, cracked: false };
  prop.draw = () => {
    const ctx = env.ctx, x0 = Math.round(mite.x - (w / 2) * s), y0 = Math.round(ground());
    for (let r = 0; r < h; r++) {
      if (r >= h * prop.level) break;
      const half = r < h - 2 ? w / 2 : r === h - 2 ? w / 2 - 1 : w / 2 - 2.5;   // a rounded top
      for (let c = 0; c < w; c++) {
        if (Math.abs(c + 0.5 - w / 2) > half) continue;
        const v = hash(c, r, seed), crack = prop.cracked && (c === Math.round(w / 2 - 1 + (r % 2)) || (r === 3 && c > 1 && c < 5));
        ctx.fillStyle = crack ? STONE[0] : STONE[v < 0.15 ? 1 : v < 0.6 ? 2 : v < 0.9 ? 3 : 4];
        ctx.fillRect(x0 + c * s, y0 - (r + 1) * s, s, s);
      }
    }
  };
  props.add(prop);
  return prop;
}

// The stone crumbling to rubble at (x, y): chips bursting out and a few bigger ones tumbling down.
export function crumble(x, y, s) {
  fx.burst(x, y, s, CHIPS, 16, 12, 60, 560);
  for (let k = 0; k < 6; k++) fx.emit({ kind: 'square', x: x + rand(-4, 4) * s, y: y + rand(-2, 2) * s, vx: rand(-8, 8) * s, vy: -rand(6, 14) * s, g: 70 * s, life: rand(500, 800), size: rand(0.6, 1), color: pick(CHIPS), fade: 1 });
}
