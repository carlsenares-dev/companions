// His bed quilt. A stitch pulls out, then another.
import { animate, clamp } from '../core.js';
import { handPoint } from '../companion.js';
import { blit, linePx } from '../pixels.js';
import { props } from '../stage.js';
import { drawThread, lookOf } from './sewparts.js';
import { letDown } from './letdown.js';

export default {
  label: 'Loose seam',
  size: 'medium',
  down: true,
  travel(spot, g, from) {
    const me = g.me, p = me.pose;
    let rise, rip = 0;
    const quilt = { owner: me, kind: 'quilt', draw(now) {
      if (!me.rig) return;
      const s = me.s, look = lookOf(me), px = [];
      const rows = (look.design || me.design).body.variants.nap.art.slice(-4);
      const top = Math.round((me.rig.hatTop + 1) * rise) - 12;
      for (let c = -15; c < 15; c++) {
        const col = Math.floor((c + 15) / 2);
        const fold = Math.round(c * c / 55);
        for (let r = 0; r < 8; r++) {
          const ink = rows[r >> 1][col];
          if (ink === '.' || (Math.abs(c - 3) < rip && r >= 8 - rip * 2)) continue;
          px.push([c, top + fold + r, '@' + ink]);
        }
      }
      for (const d of [-1, 1]) {
        const h = handPoint(me, d < 0 ? 'L' : 'R');
        const x = Math.round((h.x - me.x) / s), y = Math.round((h.y - me.y) / s);
        for (let i = 0; i < 4; i++) px.push(...linePx(d * (14 - i), top + 8, x, y, i ? '@G' : '@L'));
      }
      blit(px, me.x - s / 2, me.y - s / 2, s, now, look);
      if (rip) drawThread(me, { x: me.x + (3 - rip) * s, y: me.y + (top + 7) * s },
        { x: me.x + (3 + rip) * s, y: me.y + (top + 7) * s }, now, rip);
    } };
    function lift(u) {
      props.add(quilt);
      rise = u;
      quilt.alpha = Math.min(1, u * 4);
      p.armL = p.armR = 1.3 + u;
    }
    return letDown(spot, g, from, {
      opens: 460, sink: 24, sway: [2, 1700], tilt: 0.06,
      leave: g => animate(570, g, lift),
      frame({ t, open, left }) {
        if (!open) return;
        lift(open);
        rip = clamp(Math.floor(t / 400) - 1, 0, 3);
        if (rip) { p.eyes = left < 6 ? 'down' : 'up'; p.variant = 'oh'; p.armR -= 0.2 * rip; }
      },
      async lands(g) {
        if (!rise) return;
        p.eyes = 'up';
        await animate(540, g, t => lift(1 - t * t));
      },
      clean: () => props.delete(quilt),
    });
  },
};
