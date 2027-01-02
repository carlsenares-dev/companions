// Down under its own canopy (the Kasa-obake): it hops off, opens up wide with a whoomp and drifts
// down like an umbrella let go in the wind, swaying from side to side with its leg dangling. Just
// above the ground it folds up again and lands on its one foot. Dropped, it tumbles a moment before
// it gets itself open.
//
// It's only a way down ("down": true); up and across the wind takes it (gustride.js). openUp and
// foldUp are for its other moves. A design needs an "open" look for them.

import { clockNow } from '../clock.js';
import { animate, wait, rand } from '../core.js';
import { spotPoint, setShape, pulse } from '../companion.js';
import { upInstead } from '../travel.js';
import * as fx from '../particles.js';
import { sinkTo } from './descend.js';

const SINK = 16;                 // how fast it drifts down, its pixels per second
const SWAY = 0.17;               // how far it sways to a side (radians)
const LATE = 260;                // ms it falls before it's open, when it was dropped
const AIR = ['#FFFFFF', '#E8EEF4', '#D5DEE8'];
const DUST = ['#E9E2D8', '#D8CFC2'];

// WHOOMP: open at once, a puff of air out to both sides under its rim.
export function openUp(me) {
  const s = me.s, y = me.y - me.jump - (me.shape.leg + 2) * s;
  me.pose.variant = 'open';
  pulse(me, 'squash');
  for (const d of [-1, 1]) for (let k = 0; k < 4; k++) {
    fx.emit({ kind: 'square', x: me.x + d * rand(4, 6.5) * s, y: y + rand(-1, 2) * s, vx: d * rand(14, 26) * s, vy: rand(-2, 4) * s, life: rand(220, 340), size: rand(0.5, 0.8), color: AIR[k % 3], shrink: true, fade: 0.9 });
  }
}
// Folded up again: long and slim for a moment.
export function foldUp(me) {
  me.pose.variant = null;
  pulse(me, 'stretch');
}

export default {
  label: 'Umbrella drop',
  size: 'medium',
  down: true,
  async travel(spot, g, from) {
    const me = g.me, p = me.pose, s = me.s;
    let end = spotPoint(me, spot);
    if (!end) return;
    if (end.y < me.y + 4 * s) return upInstead(spot, g, from);
    try {
      setShape(me, 'normal', 'front');
      if (from) {
        // A look down, a crouch, and off it hops, opening at the top of it.
        p.eyes = 'down';
        pulse(me, 'squash');
        await wait(220, g);
      } else p.eyes = 'wide';
      let open = false, fell = 0, t0 = 0;
      me.rotAround = 'top';
      const late = from ? 200 : LATE;
      await sinkTo(g, spot, end, { vy: from ? -26 * s : 0, sink: SINK, caught: () => open, each: (dt, left) => {
        fell += dt * 1000;
        if (!open && fell > late) { open = true; t0 = clockNow(); openUp(me); p.eyes = 'center'; }
        if (!open) { if (!from) me.rot = 0.12 * Math.sin(fell / 45); return; }
        // Side to side, upright again as it gets there.
        const sway = Math.sin((clockNow() - t0) / 420) * Math.min(1, (clockNow() - t0) / 500, left / (8 * s));
        me.rot = SWAY * sway;
        if (p.variant && left < 3 * s) foldUp(me);
      } });
      me.rot = 0; me.rotAround = 'feet';
      if (p.variant) foldUp(me);
      pulse(me, 'squash');
      fx.burst(me.x, me.y, s, DUST, 5, 5, 0, 280);
      await wait(180, g);
      // A small hop to shake itself straight.
      await animate(240, g, t => { me.jump = 4 * 2 * s * t * (1 - t); });
      pulse(me, 'squash');
      await wait(120, g);
    } finally {
      Object.assign(me, { rot: 0, rotAround: 'feet', jump: 0 });
      Object.assign(p, { variant: null, eyes: 'center' });
    }
  },
};
