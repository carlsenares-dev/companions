// It lays a road of water with its trunk and pads along the stream through the air.
import { clamp, wait, animate, lerp } from '../core.js';
import { setShape, spotPoint, spotScale } from '../companion.js';
import { props } from '../stage.js';
import { ride } from './waterway.js';
import { stream, bezier } from './water.js';
import { trunkTip, WATER } from './slonikparts.js';

export default {
  label: 'Water road',
  size: 'big',
  async travel(spot, g) {
    const me = g.me, p = me.pose, to = spotPoint(me, spot);
    if (!to) return;
    const s0 = me.s, s1 = spotScale(me, spot), dir = Math.sign(to.x - me.x) || me.face || 1;
    setShape(me, 'side', 'side', dir);
    await wait(220, g);
    p.variant = 'vacuum';
    const start = { x: me.x, y: me.y }, landing = { x: start.x + dir * 10 * s0, y: start.y };
    const jet = stream(me, t => {
      const a = trunkTip(me);
      return bezier(a, { x: a.x + dir * 5 * me.s, y: a.y - 4 * me.s }, { x: landing.x, y: landing.y - 3 * me.s }, landing, t);
    }, WATER, { w: 1.6, bright: true, front: true });
    try {
      await animate(380, g, t => { jet.to = t; });
      await animate(180, g, t => { jet.from = t; });
      props.delete(jet);
      p.variant = null;
      const ms = clamp(Math.hypot(to.x - me.x, to.y - me.y) / (37 * s0), 0.9, 4) * 1000;
      await ride(g, spot, WATER, { ms, w: 3, on(q, t) {
        me.x = q.x; me.y = q.y;
        me.s = Math.round(lerp(s0, s1, clamp((t - 0.65) / 0.35, 0, 1)));
        p.legs = 'walk'; p.stride = t * ms / 230;
        me.rot = dir * 0.04 * Math.sin(Math.PI * t);
      } });
    } finally {
      props.delete(jet);
      me.rot = 0; me.bob = 0;
      Object.assign(p, { variant: null, legs: 'stand', stride: 0 });
    }
    setShape(me, 'normal', 'front');
    await wait(200, g);
  },
};
