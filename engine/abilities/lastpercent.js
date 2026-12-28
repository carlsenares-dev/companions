// The last percent (Almost), against a pest: it turns side-on and charges up, the light in it filling to
// 99 %, and there it's stuck. The pest looks at it, comes closer, and closer still, and pokes it. 100 %!
// All that was in it shoots out of its front end in one great beam, and the pest is gone. So is its fill,
// for a moment.

import { clockNow } from '../clock.js';
import { env, wait, animate, clamp, isCurrent, easeOut } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { miteTo, killMite } from '../acts.js';
import { filled, COLS } from './percent.js';

const ROWS = [[-7, 5, 'l'], [-6, 3, 'e'], [-5, 1, 'w']];         // the beam's bands, as high as its fill: from which row, how many, how bright

export default {
  label: 'Full charge',
  range: 'far',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1, x0 = me.x, q = { pct: 99, glint: 0 };
    let beam = null, endDrawing;
    try {
      setShape(me, 'side', 'side', dir);
      endDrawing = filled(g, () => q);
      p.legs = 'spread'; p.eyes = 'closed';
      await animate(mite.foe ? 620 : 900, g, t => { q.pct = 99 * easeOut(t); q.glint = Math.floor(clockNow() / 50) % (COLS + 4); });
      q.pct = 99; q.glint = 0;
      // Stuck, now of all times.
      p.eyes = 'wide'; p.variant = 'oh';
      const near = (me.shape.bw / 2 + 4) * s;
      if (mite.foe) await wait(260, g);
      else {
        await wait(420, g);
        p.variant = 'wavy';
        await miteTo(g, mite, me.x + dir * (near + 7 * s), 700);
        await wait(260, g);
        await miteTo(g, mite, me.x + dir * near, 420);
        await wait(220, g);
        // Poke.
        const d = mite.dx;
        await animate(170, g, t => { if (mite.alive) mite.dx = d - dir * 3 * s * Math.sin(t * Math.PI); });
        mite.dx = d;
        fx.star(me.x + dir * (me.shape.bw / 2 + 1) * s, me.y - 5 * s, 300);
      }
      // 100 %.
      q.pct = 100; p.eyes = 'center'; p.variant = 'grin';
      pulse(me, 'stretch');
      await wait(mite.foe ? 110 : 330, g);
      const from = () => me.x + dir * (me.shape.bw / 2) * s, far = Math.max(Math.abs(mite.x - from()) + 14 * s, 30 * s), t0 = clockNow();
      const tone = { l: '@h', e: '@[', w: '#FFFFFF' };
      beam = { kind: 'beam', owner: me, k: 1, drawFront(now) {
        const ctx = env.ctx, x = Math.round(from()), n = Math.round(far * clamp((now - t0) / 110, 0, 1) / s);
        for (const [r, rows, c] of ROWS) {
          const h = Math.round(rows * beam.k), top = r + Math.round((rows - h) / 2), len = Math.max(0, n - (c === 'l' ? 2 : c === 'e' ? 1 : 0));
          if (h < 1) continue;
          ctx.fillStyle = tone[c][0] === '@' ? me.look.color(tone[c], 0, 0, now) : tone[c];
          ctx.fillRect(dir > 0 ? x : x - len * s, Math.round(me.y) + top * s, len * s, h * s);
        }
      } };
      props.add(beam);
      p.legs = 'walkB';
      me.moving = true;
      await animate(110, g, t => { me.x = x0 - dir * 2 * s * t; });
      mite.hit = 1;
      fx.burst(mite.x, me.y - 5 * s, s, ['#FFFFFF', me.look.color('@[', 0, 0, clockNow()), ...mite.colors.slice(0, 2)], 14, 16, 0, 420);
      killMite(mite);
      // It pours out until it's empty.
      await animate(mite.foe ? 300 : 460, g, t => { q.pct = 99 * (1 - t); beam.k = 1 - t * t; });
      props.delete(beam); beam = null;
      q.pct = 0;
      p.eyes = 'wide'; p.variant = null;
      await animate(200, g, t => { me.x = x0 - dir * 2 * s * (1 - t); });
      me.x = x0; me.moving = false; p.legs = 'stand';
      if (!mite.foe) { p.eyes = 'left'; await wait(320, g); p.eyes = 'center'; }
      await animate(mite.foe ? 320 : 900, g, t => { q.pct = 99 * (1 - (1 - t) ** 2.4); });
    } finally {
      endDrawing?.();
      if (beam) props.delete(beam);
      if (isCurrent(g)) { me.x = x0; me.moving = false; Object.assign(p, { variant: null, legs: 'stand', eyes: 'center' }); }
    }
    setShape(me, 'normal', 'front');
    await wait(150, g);
  },
};
