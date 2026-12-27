// Napping with its cap on (Giga): it yawns, its cap pops off its back end, flips over its head and
// lands on its plug like a nightcap, click. Its eyes close, its light goes off and breathes slowly
// on and off, the way a sleeping computer's does. Waking, its light blinks on, and the cap flips
// back down onto its back end.

import { napSwap, endDrawing } from './temporary.js';
import { animate, wait } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import { capProp, capArc, click, lightOn, glowProp } from './usbparts.js';

const BREATH = 3200;             // ms in and out, its light breathing
const LIGHT = '#9CFFC0';
const naps = new WeakMap();

// The cap flying from one end of it to the other, as the look `to` takes over when it lands.
async function flipCap(g, up, to) {
  const me = g.me, s = me.s, cap = capProp(me);
  try {
    cap.front = true;
    Object.assign(cap, up ? { x: me.x, y: me.y - 3 * s, up: false } : { x: me.x, y: me.y - 9 * s, up: true });
    me.pose.variant = 'nocap';
    pulse(me, 'squash');
    click(me, me.x, cap.y);
    await capArc(g, cap, up ? { x: me.x, y: me.y - 9 * s } : { x: me.x, y: me.y - 3 * s }, 420, 7 * s, true);
    me.pose.variant = to;
    click(me, me.x, up ? me.y - 12 * s : me.y - s);
  } finally { props.delete(cap); }
}


export default {
  label: 'Cap nap',
  sleep: {
    cutShort: endDrawing,
    async fallAsleep(g) {
      const me = g.me, p = me.pose;
      standHere(me);
      setShape(me, 'normal', 'front');
      p.eyes = 'up';
      await flipCap(g, true, 'capped');
      await wait(250, g);
      p.eyes = 'closed';
      // Its light goes off, and breathes. It's off only while the nap is on stage, so a nap cut
      // short (its things cleared away) leaves it on again.
      const glow = glowProp(me, LIGHT);
      naps.set(me, glow);
      napSwap(me, () => (props.has(glow) ? { e: 'o' } : null));
      await animate(500, g, t => { glow.level = 0.2 * t; });
    },
    sleeping(me, now) {
      const glow = naps.get(me);
      if (glow) glow.level = 0.08 + 0.5 * (0.5 + 0.5 * Math.sin(now * 2 * Math.PI / BREATH));
      me.pose.variant = 'capped';
    },
    zeds: me => ({ x: me.x + 4 * me.s, y: (me.bbox ? me.bbox.t : me.y - 14 * me.s) + me.s }),
    async wakeUp(g) {
      const me = g.me, glow = naps.get(me);
      naps.delete(me);
      if (glow) props.delete(glow);
      lightOn(me);
      await wait(200, g);
      await flipCap(g, false, null);
      me.pose.variant = null;
    },
  },
};
