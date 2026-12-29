// Perching up high, glowing like a beacon: now and then it flies up to somewhere high nearby (the
// top of a window, a line of text high up), looks out over everything, then spreads its wings and
// glows: a warm halo of light swells and pulses round it and sparks rise off it. Then it folds its
// wings and stays up there a while. With nowhere higher to go, it glows where it is.
//
// The light is its own fire (fire.js); ablaze is its glow (firestreak.js).

import { clockNow } from '../clock.js';
import { env, rand, pick, wait, animate } from '../core.js';
import { setShape } from '../companion.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import { Recent } from '../recent.js';
import * as fx from '../particles.js';
import { chooseSpot } from '../acts.js';
import { travelTo } from '../travel.js';
import { can } from '../catalog.js';
import { fireOf } from './fire.js';
import { ablaze } from './firestreak.js';

const HIGHER = 40;               // how much higher a spot must be to fly up to it, its pixels
const AROUND = 260;              // ...and how far to either side it looks for one

// A round patch of pixels of radius r (to the nearest half pixel) around (0, 0), in one color.
const discs = new Recent(64);
function disc(r, color) {
  const halfSteps = Math.round(r * 2), key = `${halfSteps}${color}`;
  const kept = discs.get(key);
  if (kept) return kept;
  const px = [], h = halfSteps / 2, R = Math.ceil(h);
  for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) if (Math.hypot(x, y) <= h + 0.3) px.push([x, y, color]);
  discs.set(key, px);
  return px;
}

// A halo, drawn behind everyone: rings of soft light round (x, y), its colors from the middle out,
// `size` of its pixels across the outer ring, swelling with `glow` (0..1) and pulsing slowly.
export function haloProp(me, colors, x, y, size = 17) {
  const prop = { kind: 'halo', owner: me, alpha: 1, glow: 0, x, y, draw(now) {
    const ctx = env.ctx, s = me.s, pulse = 1 + 0.12 * Math.sin(now / 280);
    for (const [r, a, k] of [[1, 0.1, 2], [0.7, 0.14, 1], [0.47, 0.2, 0]]) {
      ctx.globalAlpha = prop.alpha * a * prop.glow;
      blit(disc(r * size * pulse * (0.6 + 0.4 * prop.glow), colors[k]), prop.x - s / 2, prop.y - s / 2, s, now, null);
    }
    ctx.globalAlpha = 1;
  } };
  props.add(prop);
  return prop;
}

export default {
  label: 'Glows up high',
  size: 'medium',
  async idle(g) {
    const me = g.me, p = me.pose, fire = fireOf(me);
    if (me.anchor?.rest === 'lean') return;
    // Up somewhere high nearby, if there's somewhere (on its wings of fire, if it flies that way).
    const s0 = me.s, y0 = me.y, x0 = me.x;
    const spot = chooseSpot(me, { filter: l => { const q = l.geom(); return !!q && q.y < y0 - HIGHER * s0 && q.x2 > x0 - AROUND * s0 && q.x1 < x0 + AROUND * s0; } });
    if (spot) {
      await travelTo({ ...spot, rest: 'stand' }, g, can(me, 'firewings') ? 'firewings' : undefined);
    }
    const s = me.s;
    setShape(me, 'normal', 'front');
    // It looks out over everything.
    for (const look of ['left', 'right', 'center']) { p.eyes = look; await wait(rand(500, 800), g); }
    // Wings spread, and it glows.
    const halo = haloProp(me, fire, me.x, me.y - 9 * s);
    try {
      p.variant = 'spread';
      fx.burst(me.x, me.y - 10 * s, s, fire.slice(0, 3), 10, 8, -6, 420);
      await animate(2600, g, t => {
        const up = Math.min(1, t * 4), down = t > 0.8 ? (1 - t) / 0.2 : 1;
        halo.glow = up * down;
        halo.x = me.x; halo.y = me.y - 9 * s;
        me.tint = ablaze(fire, 0.25 * up * down * (0.8 + 0.2 * Math.sin(clockNow() / 280)));
        if (t > 0.3 && t < 0.6) p.eyes = 'closed'; else p.eyes = 'center';
        if (Math.random() < 0.35 * up * down) fx.emit({ kind: 'square', x: me.x + rand(-16, 16) * s, y: me.y - rand(4, 18) * s, vx: rand(-1, 1) * s, vy: -rand(5, 10) * s,
          life: rand(400, 700), size: rand(0.35, 0.6), color: pick(fire.slice(0, 3)), shrink: true, fade: 0.9 });
      });
    } finally {
      props.delete(halo);
      me.tint = null;
      Object.assign(p, { variant: null, eyes: 'center' });
    }
    await wait(300, g);
  },
};
