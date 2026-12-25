// The ahuizotl gets about whether he wants to or not: the hand on his tail points to where it would like to be, takes
// hold of the place, and pulls. He goes along backwards, all his legs braking.

import { clockNow } from '../clock.js';
import { wait, animate, clamp, lerp, easeInOut } from '../core.js';
import { spotPoint, spotScale, pulse } from '../companion.js';
import * as fx from '../particles.js';
import { onFours } from './bluedye.js';
import { tailHand, goes, goesHome, waves } from './tailhand.js';

export default {
  label: 'His tail pulls him along',
  async travel(spot, g) {
    const me = g.me, p = me.pose, s = me.s;
    let end = spotPoint(me, spot);
    if (!end) return;
    const dir = Math.sign(end.x - me.x) || 1, there = dir > 0 ? 'right' : 'left';
    const where = () => { end = spotPoint(me, spot) || end; return end; };
    let hand = null;
    try {
      onFours(me);
      hand = tailHand(me, { front: true });
      // Over there!
      const a = Math.atan2(end.x - me.x, -(end.y - me.y));
      await goes(g, hand, { x: me.x + 8 * s, y: me.y - 14 * s }, 260, { rot: a, look: 'point' });
      p.eyes = there;
      await wait(420, g);
      p.eyes = 'wide'; p.variant = 'oops';
      await wait(300, g);
      // It goes and takes hold.
      const x0 = me.x, y0 = me.y, dist = Math.hypot(end.x - x0, end.y - y0), high = Math.min(end.y, y0) - 12 * s;
      onFours(me, 'side', -dir); p.eyes = 'wide';
      hand.look = 'open';
      await goes(g, hand, () => { const q = where(); return { x: q.x, y: q.y - 3 * s }; }, clamp(dist / (130 * s), 0.28, 0.7) * 1000, { rot: Math.PI, arc: 4 });
      hand.look = 'fist';
      fx.puff(end.x, end.y - 2 * s, s);
      hand.slack = 0.45;
      await wait(180, g);
      // He doesn't want to.
      p.legs = 'walk'; me.rotAround = 'feet';
      let next = 0;
      await animate(520, g, t => {
        p.stride = clockNow() / 28;
        me.x = x0 + dir * 4 * s * t * t; me.rot = dir * 0.12 * t;
        if (clockNow() > next) { next = clockNow() + 60; fx.emit({ kind: 'square', x: me.x - dir * 5 * s, y: me.y - s / 2, vx: -dir * 9 * s, vy: -8 * s, g: 40 * s, life: 340, size: 0.9, color: '#D8CFC2', fade: 0.9 }); }
      });
      const x1 = me.x, s0 = me.s;
      await animate(clamp(dist / (95 * s), 0.45, 1.1) * 1000, g, t => {
        const q = where(), k = easeInOut(t), u = 1 - k;
        me.s = lerp(s0, spotScale(me, spot), k);
        me.x = lerp(x1, q.x, k);
        me.y = u * u * y0 + 2 * u * k * high + k * k * q.y;
        me.rot = dir * (0.12 + 0.25 * Math.sin(Math.PI * k));
        p.stride = clockNow() / 40;
        hand.x = q.x; hand.y = q.y - 3 * me.s; hand.front = k < 0.7;
      });
      const q = where();
      Object.assign(me, { x: q.x, y: q.y, rot: 0 });
      hand.slack = 1;
      p.legs = 'stand';
      pulse(me, 'sideSquash');
      fx.puff(me.x - 4 * s, me.y - s, s); fx.puff(me.x + 4 * s, me.y - s, s);
      await wait(160, g);
      onFours(me); p.variant = 'oops'; p.eyes = 'right';
      await goesHome(g, hand, 380);
      await wait(260, g);
      await waves(g, hand, 2);
      p.variant = null; p.eyes = 'closed';
      await wait(300, g);
    } finally {
      hand?.end();
      me.rot = 0;
      onFours(me); p.eyes = 'center';
    }
  },
};
