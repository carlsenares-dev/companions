// Apollo's sun, for his moves: the sun disk with its soft glow and its turning rays (sunlight.js's
// disk and rays, in the colors of the outfit he wears: letters Y, G, g and R), which can rise or
// sink behind a horizon; and the dusk that falls on him as it sets. Not an ability itself.

import { env } from '../core.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import { blendHex } from '../color.js';
import { sunOf, diskPx, rays } from './sunlight.js';
import { fillDisc } from './moonlight.js';

export { sunOf };

// The sun as a prop with its middle at (x, y): `r` of his pixels across the middle, its rays
// reaching `rays` (0..1) of their length, a glow around it and `alpha` to fade it. With `horizon`
// (a y on screen) only what's above that line shows, so it can rise from behind a surface or set
// behind it. Drawn behind the companions, or in front with front: true.
export function sunProp(me, { x, y, r = 5, rays: reach = 1, glow = 1, alpha = 1, front = false, horizon = null } = {}) {
  const prop = { kind: 'sun', redraw: 'still', owner: me, x, y, r, rays: reach, glow, alpha, horizon, sun: sunOf(me), s: me.s };
  const draw = now => {
    const { s, sun } = prop, ctx = env.ctx, a = ctx.globalAlpha, clip = prop.horizon != null;
    if (clip) { ctx.save(); ctx.beginPath(); ctx.rect(-1e5, -1e5, 2e5, prop.horizon + 1e5); ctx.clip(); }
    try {
      if (prop.glow > 0) {                     // its glow: two soft rings of warm light
        ctx.fillStyle = sun[2];
        for (const [grow, k] of [[5, 0.08], [2.5, 0.15]]) {
          ctx.globalAlpha = a * k * prop.glow;
          fillDisc(ctx, prop.x, prop.y, prop.r + grow, s);
        }
        ctx.globalAlpha = a;
      }
      if (prop.rays > 0) rays(me, prop.x, prop.y, prop.r, prop.rays, sun, now);
      blit(diskPx(prop.r, sun), prop.x - s / 2, prop.y - s / 2, s, now, null);
    } finally {
      if (clip) ctx.restore();
    }
  };
  if (front) prop.drawFront = draw; else prop.draw = draw;
  props.add(prop);
  return prop;
}

// Dusk falling on him, `k` (0..1) of the way: a tint (me.tint) that dims his colors toward a
// violet evening blue. Null when there's none.
const DUSK = '#3C3256';
export const dusk = k => (k > 0.01 ? c => (c[0] === '#' ? blendHex(c.slice(0, 7), DUSK, k) : c) : null);
