// Light as a cloud: the sheep takes a deep breath and its wool puffs up, once, twice, until it is a
// cloud, its legs tucked away in it and its head looking out in front. Off the ground it drifts, up
// and over to its spot in no hurry, wisps of wool trailing off behind it. Over its spot it sinks, lets
// the air out, poof, and lands on its four legs again.
//
// Its design draws the look "cloud" in its side view, a size of its own. wisps() is for its other
// moves too.

import { clockNow } from '../clock.js';
import { clamp, lerp, rand, chance, easeInOut, tick, wait, animate } from '../core.js';
import { spotPoint, setShape, pulse } from '../companion.js';
import * as fx from '../particles.js';

const SPEED = 26;                // its pixels per second

// n wisps of its wool, in its own colors, drifting off from (x, y).
export function wisps(me, n, { x = me.x, y = me.y - me.jump - 6 * me.s, spread = 6, vx = 0, rise = 3, life = 800 } = {}) {
  const s = me.s, tag = ['@l', '@W', '@w'];
  for (let i = 0; i < n; i++) {
    const color = me.look.color(tag[i % 3], 0, 0, 0), px = x + rand(-spread, spread) * s, py = y + rand(-spread, spread) * 0.6 * s;
    // A wisp: a soft little tuft, two pixels and one on top.
    for (const [dx, dy, size] of [[0, 0, 1.3], [1.1, 0.1, 1.1], [0.5, -0.8, 0.9]]) {
      fx.emit({ kind: 'square', x: px + dx * s, y: py + dy * s, vx: vx + rand(-1, 1) * s, vy: -rand(0.3, 1) * rise * s, life: rand(0.7, 1.1) * life, size, color, shrink: true, fade: 0.8 });
    }
  }
}

// Into a look of its own size, or back into its usual side view.
function become(me, name, art) {
  me.pose.variant = name;
  if (art) me.target = { bw: art[0].length, bh: art.length, leg: 0, view: 'side', face: me.face };
}

export default {
  label: 'Wool cloud',
  size: 'medium',
  async travel(spot, g) {
    const me = g.me, s = me.s, p = me.pose, art = me.design.body.side.variants.cloud.art;
    let end = spotPoint(me, spot);
    if (!end) return;
    const x0 = me.x, y0 = me.y, dir = Math.sign(end.x - x0) || me.face || 1;
    setShape(me, 'side', 'side', dir);
    await wait(260, g);
    try {
      // A deep breath, and another: it puffs up.
      p.eyes = 'closed';
      pulse(me, 'stretch');
      await wait(220, g);
      p.legs = 'none';
      become(me, 'cloud', art);
      wisps(me, 6, { rise: 6 });
      await animate(420, g, t => { me.jump = 3 * s * easeInOut(t); });
      p.eyes = dir > 0 ? 'right' : 'left';
      // Up, over and down, swaying like something with no weight at all.
      const dist = Math.hypot(end.x - x0, end.y - y0), dur = clamp(dist / (SPEED * s), 1.6, 5.5) * 1000;
      const peak = Math.min(y0, end.y) - clamp(dist * 0.12, 5 * s, 12 * s), t0 = clockNow();
      let next = t0;
      for (;;) {
        await tick(g);
        const now = clockNow(), t = Math.min(1, (now - t0) / dur);
        end = spotPoint(me, spot) || end;
        me.x = lerp(x0, end.x, easeInOut(t));
        const up = easeInOut(Math.min(1, t / 0.55)), down = easeInOut(clamp((t - 0.45) / 0.55, 0, 1));
        me.y = lerp(lerp(y0, peak, up), end.y, down);
        me.bob = Math.round(Math.sin(now / 420) * 1.5) * s;
        me.rot = 0.04 * Math.sin(now / 650);
        if (now > next) { next = now + 150; wisps(me, 1, { x: me.x - dir * 9 * s, y: me.y - me.jump - 5 * s, spread: 3, vx: -dir * 3 * s, rise: 1, life: 950 }); }
        if (t >= 1) break;
      }
      me.bob = 0; me.rot = 0;
      // Poof: the air goes out of it and its legs come down.
      p.eyes = 'closed';
      wisps(me, 8, { rise: 7, spread: 8 });
      become(me, null);
      p.legs = 'stand';
      setShape(me, 'side', 'side', dir);
      await animate(170, g, t => { me.jump = 3 * s * (1 - t * t); });
      me.jump = 0;
      pulse(me, 'sideSquash');
      await wait(240, g);
    } finally {
      me.bob = 0; me.rot = 0; me.jump = 0;
      if (p.variant === 'cloud') p.variant = null;
      Object.assign(p, { legs: 'stand', eyes: 'center' });
    }
    if (chance(0.3)) wisps(me, 1, { y: me.y - 12 * s });
    setShape(me, 'normal', 'front');
    await wait(160, g);
  },
};
