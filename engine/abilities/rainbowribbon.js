// Dancing a figure eight with a rainbow ribbon, just for the joy of it (Spark): it rises a little,
// glows, and swoops through the air in a lazy figure eight, upright and turned the way it's going
// (it turns round at each end), leaning into the curves, its rainbow tail (shootingstar.js)
// streaming behind it like a ribbon; then it settles back on its spot and beams as the ribbon fades.
// The eight is as wide as there's room for beside it, and where there's too little, it doesn't.

import { clockNow } from '../clock.js';
import { env, animate, wait, clamp, easeInOut, easeOut } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { tailProp } from './shootingstar.js';
import { glowing, middleOf, pointsOf } from './twinkle.js';
import { fitted, painted } from './anybody.js';

const WIDE = [9, 15];            // how far it swoops out to each side, its pixels: at least, at most (these for a body 11 to 15 wide)
const NEAR = 11;                 // at most, for somebody painted: it stays near its spot
const HIGH = 5;                  // how far it rises and dips in the curves, its pixels
const RISE = 6;                  // how high it rises first, its pixels
const DANCE = 3000;              // ms for the figure eight
const RIBBON = 1500;             // ms the ribbon trails behind it

export default {
  label: 'Dances a rainbow ribbon',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s, x0 = me.x, half = (me.shape.bw / 2) * s, { bw, bh, leg } = me.shapes.normal;
    const wide = Math.min(painted(me) ? (bw > 15 ? NEAR + (bw - 15) / 2 : fitted(NEAR, bw, 11, 15)) : WIDE[1], (Math.min(x0, env.W - x0) - half) / s), high = fitted(HIGH, bh + leg, 12, 18);
    if (wide < Math.min(WIDE[0], fitted(WIDE[0], bw, 11, 15))) return;                                   // no room beside it
    const dir = x0 < env.W / 2 ? 1 : -1;                          // out toward the roomier side first
    let tail = null;
    try {
      // Up a little, glowing.
      setShape(me, 'side', 'side', dir);
      await animate(380, g, t => { me.jump = RISE * s * easeOut(t); me.tint = glowing(me, 0.15 * t); });
      // The figure eight, the ribbon behind it. (Moving, so it isn't kept on its spot meanwhile.)
      tail = tailProp(me, RIBBON, fitted(2.6, Math.min(bw, bh + leg), 11, 18));
      me.moving = true;
      let face = dir;
      await animate(DANCE, g, t => {
        const a = 2 * Math.PI * easeInOut(t);
        me.x = x0 + dir * Math.sin(a) * wide * s;
        me.jump = RISE * s + Math.sin(2 * a) * high * s;
        // Turned the way it goes (round at each end), and leaning into the curve.
        const vx = dir * Math.cos(a), vy = Math.cos(2 * a) * 2 * high / wide;
        const now = Math.sign(vx) || face;
        if (now !== face) { face = now; setShape(me, 'side', 'side', face); }
        me.rot = clamp(-face * vy * 0.08, -0.08, 0.08);
        const m = middleOf(me);
        tail.add(m.x, m.y, clockNow());
      });
      Object.assign(me, { x: x0, rot: 0, moving: false });
      // Down onto its spot again, beaming, as the ribbon fades.
      p.eyes = 'closed';
      animate(RIBBON, g, t => { tail.alpha = 1 - t; }).catch(() => {});
      await animate(380, g, t => { me.jump = RISE * s * (1 - easeInOut(t)); me.tint = glowing(me, 0.15 * (1 - t)); });
      me.jump = 0; me.tint = null;
      setShape(me, 'normal', 'front');
      pulse(me, 'squash');
      const [tip] = pointsOf(me);
      fx.star(tip.x, tip.y - 2 * s, 480);
      await wait(600, g);
    } finally {
      if (tail) props.delete(tail);
      Object.assign(me, { x: x0, jump: 0, rot: 0, tint: null, moving: false });
      p.eyes = 'center';
    }
    setShape(me, 'normal', 'front');
  },
};
