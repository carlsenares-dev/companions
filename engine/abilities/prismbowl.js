// Sun through a bowl of water (Marigold): a ray comes down on it, and on the other side a little rainbow lies on the
// ground. "Oh! A rainbow!" She swims to and fro, the water swings, and the rainbow swings with it. Then the sun's gone
// again, and there was never a rainbow.
//
// The ray and the rainbow are a prop, its bands going out from where the light leaves the glass.

import { clockNow } from '../clock.js';
import { env, wait, animate, clamp, lerp, hash, chance } from '../core.js';
import { setShape } from '../companion.js';
import { props } from '../stage.js';
import { standHere } from '../acts.js';
import * as fx from '../particles.js';
import { discover, drift } from './castleagain.js';
import { swims, turned, upright } from './bowlroll.js';

const BANDS = ['#FF5D6C', '#FF9A3C', '#FFE14A', '#4FD67A', '#3FB4FF', '#6A7BFF', '#B06BFF'];
const LONG = 15;                              // how far out the rainbow's end is, its pixels

function light(me, dir) {
  const prop = { kind: 'prism', owner: me, alpha: 1, ray: 0, bow: 0, swing: 0,
    // The ray, behind her: from up over her shoulder down to the bowl, a slanted band of light.
    draw() {
      if (prop.ray <= 0) return;
      const s = me.s, ctx = env.ctx, a = ctx.globalAlpha, y0 = me.y - me.jump;
      ctx.fillStyle = '#FFF1B8';
      for (let r = 7; r < 32; r++) {
        ctx.globalAlpha = a * prop.ray * 0.6 * clamp((32 - r) / 16, 0, 1);
        const x = me.x - dir * (r - 7) * 0.7 * s;
        ctx.fillRect(Math.round(x - 3 * s), Math.round(y0 - (r + 1) * s), 6 * s, s);
      }
      ctx.globalAlpha = a;
    },
    // The rainbow, in front: a fan of bands from the side of the glass down to the ground.
    drawFront(now) {
      if (prop.bow <= 0) return;
      const s = me.s, ctx = env.ctx, a = ctx.globalAlpha, tw = Math.floor(now / 120), n = Math.ceil(LONG * prop.bow);
      for (let c = 0; c < n; c++) {
        const k = c / LONG, mid = lerp(6.5, 2.4, k) + prop.swing * k * 2.2, half = lerp(0.8, 3.5, k), top = Math.round(mid + half), rows = Math.max(1, Math.round(half * 2));
        for (let i = 0; i < rows; i++) {
          const r = top - i, band = Math.min(6, Math.floor(i / rows * 7));
          if (r < 0) continue;
          ctx.globalAlpha = a * (0.9 - 0.45 * k);
          ctx.fillStyle = hash(c, r, tw) < 0.03 ? '#FFFFFF' : BANDS[band];
          ctx.fillRect(Math.round(me.x + dir * (6.5 + c) * s) - (dir < 0 ? s : 0), Math.round(me.y - (r + 1) * s), s, s);
        }
      }
      ctx.globalAlpha = a;
    } };
  props.add(prop);
  return prop;
}

export default {
  label: 'Finds rainbow',
  size: 'medium',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s;
    standHere(me);
    if (!me.anchor) return;
    const room = [me.x, env.W - me.x], dir = room[1] < 25 * s ? -1 : room[0] < 25 * s ? 1 : chance(0.5) ? 1 : -1;
    const sun = light(me, dir), end = () => ({ x: me.x + dir * (6 + LONG * 0.7) * s, y: me.y - 5 * s });
    try {
      setShape(me, 'normal', 'front');
      await animate(700, g, t => { sun.ray = t; });
      p.eyes = 'up';
      await animate(420, g, t => { sun.bow = t; });
      setShape(me, 'side', 'side', dir);
      await wait(260, g);
      await discover(g, 'rainbow', end);
      // To and fro with it.
      await animate(2600, g, t => {
        const w = Math.sin(t * 4 * Math.PI);
        sun.swing = w; turned(me, dir * 0.13 * w);
        p.variant = swims(clockNow(), w > 0.3 ? 'r' : w < -0.3 ? 'l' : '', 130);
        if (Math.random() < 0.12) { const q = end(); fx.star(q.x + (Math.random() - 0.5) * 12 * s, q.y + (Math.random() - 0.5) * 6 * s, 480, { color: BANDS[Math.floor(Math.random() * 7)] }); }
      });
      upright(me);
      p.variant = null;
      await animate(700, g, t => { sun.ray = sun.bow = 1 - t; sun.swing = 0; });
      props.delete(sun);
      p.eyes = 'closed'; await wait(130, g); p.eyes = 'center';
      await drift(g, 'swim', 500);
    } finally {
      props.delete(sun);
      upright(me);
      Object.assign(p, { variant: null, eyes: 'center' });
    }
    setShape(me, 'normal', 'front');
    await wait(260, g);
  },
};
