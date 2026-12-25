// Uses if present: front look "doze" (asleep, the size of its front drawing).
//
// Hovering asleep: it stays up in the air with its eyes shut, bobbing slowly, the z's rising from
// its head. One that stands on the ground lifts off it a little first, and comes down when it wakes.

import { animate, lerp, easeInOut } from '../core.js';
import { floats, overHead } from './anybody.js';

const LIFT = 3;                // how high one on the ground lifts off it, in its pixels

export default {
  label: 'Hovers asleep',
  sleep: {
    async fallAsleep(g) {
      const me = g.me;
      if (me.design.body.variants?.doze) me.pose.variant = 'doze';
      if (!floats(me)) await animate(700, g, t => { me.jump = LIFT * me.s * easeInOut(t); });
    },
    sleeping(me, now) { me.bob = -Math.round((1 + Math.sin(now / 900)) * 0.8 * me.s); },
    zeds: overHead,
    async wakeUp(g) {
      const me = g.me, from = me.jump;
      if (me.pose.variant === 'doze') me.pose.variant = null;
      if (from) await animate(450, g, t => { me.jump = lerp(from, 0, easeInOut(t)); });
    },
  },
};
