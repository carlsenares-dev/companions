// The last stroke stays stuck to the brush.
import { animate } from '../core.js';
import { blit, linePx } from '../pixels.js';
import { props } from '../stage.js';
import { brushProp, tipOf } from './paintover.js';
import { letDown } from './letdown.js';

const inks = ['@R', '@Y', '@G', '@V'];
export default {
  label: 'Wet paint',
  size: 'medium',
  down: true,
  travel(spot, g, from) {
    const me = g.me, p = me.pose, brush = brushProp(me);
    let painted, age = 0, melt = 0;
    const paint = { owner: me, kind: 'paint', drawFront(now) {
      const s = me.s, tip = tipOf(me, brush), top = me.rig.hatTop - 9;
      const x = Math.round((tip.x - me.x) / s), y = Math.round((tip.y - me.y) / s);
      const edge = Math.floor(24 * painted) - 12, px = [];
      for (let c = -12; c <= edge; c++) {
        const i = Math.min(3, Math.floor((c + 12) / 6)), ink = inks[i];
        const r = top + Math.round(c * c / 26);
        const hem = top + 6 + (c % 3 === 0 ? 1 : 0);
        const run = Math.round(melt * (8 + (c * c % 5)));
        for (let j = r + run; j <= hem + run && (Math.abs(c) > 8 || j < me.rig.hatTop); j++) px.push([c, j, ink]);
        if (Math.abs(c) === 11) {
          const drop = (age / 670 + (c < 0 ? 0.5 : 0)) % 1;
          px.push([c, hem + 1, ink], [c, hem + 2 + Math.floor(14 * drop ** 2), ink]);
        }
      }
      // (Its stick, as soon as the brush is past the middle: down to the head.)
      if (edge > 1) for (let j = top + 6; j <= me.rig.hatTop; j++) if (!melt || j > top + 6 + 4 * melt) px.push([0, j, '@V'], [1, j, '@V']);
      if (!melt) px.push(...linePx(x, y, edge, top + 6, inks[Math.min(3, Math.floor(4 * painted))]));
      blit(px, me.x - s / 2, me.y - s / 2, s, now, me.look);
    } };
    function stroke(u) {
      props.add(paint); props.add(brush);
      painted = u;
      Object.assign(p, { armR: 'up', variant: 'nobrush', eyes: u < 1 ? 'up' : 'down' });
      brush.angle = -1.3 * (1 - u) + 0.36 * Math.sin(u * 8 * Math.PI);
    }
    return letDown(spot, g, from, {
      opens: 660, sway: [3, 1100], sink: 19,
      leave: g => animate(860, g, stroke),
      frame({ t, open }) { if (open) stroke(open); age = t; },
      async lands(g) {
        if (!painted) return;
        p.armR = 'up'; p.eyes = 'up';
        await animate(390, g, t => { melt = t * t; paint.alpha = 1 - melt; });
      },
      clean() { props.delete(brush); props.delete(paint); },
    });
  },
};
