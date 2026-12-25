// Please wait. The ring goes round in it, slower and slower, until it stands still, and then it's asleep. That's when the aerial comes out
// of its head, all by itself, and the lamp on it goes on and off, very slowly. Before it wakes up that is gone again, of course.

import { clockNow } from '../clock.js';
import { wait, animate, easeOut, easeInOut } from '../core.js';
import { setShape, snapShape } from '../companion.js';
import { props } from '../stage.js';
import { aerial, duck, ringProp } from './notaparts.js';

export default {
  label: 'Waits until it is asleep',
  sleep: {
    zeds: () => false,
    async fallAsleep(g) {
      const me = g.me, p = me.pose;
      if (me.anchor && me.anchor.rest !== 'stand') { me.anchor.rest = 'stand'; p.sit = false; }
      me.rot = 0; setShape(me, 'normal', 'front'); snapShape(me);
      Object.assign(p, { variant: 'blank', eyes: 'center' });
      const ms = 3000, rounds = 34, t0 = clockNow();
      const ring = ringProp(me, now => rounds * easeOut(Math.min(1, (now - t0) / ms)));
      me.napGear = { ring, aerial: null };
      await wait(ms, g);
      await animate(260, g, t => { ring.alpha = 1 - t; });
      props.delete(ring);
      p.variant = 'empty'; p.eyes = 'center'; await wait(300, g);
      p.eyes = 'closed'; await wait(700, g);
      const a = me.napGear.aerial = aerial(me, now => now % 2600 < 700);
      await animate(1500, g, t => { a.up = easeInOut(t); });
    },
    sleeping(me, now) {
      if (me.napGear?.aerial) me.napGear.aerial.up = 1 + 0.04 * Math.sin(now / 900);
    },
    async wakeUp(g) {
      const me = g.me, p = me.pose, gear = me.napGear;
      p.variant = 'empty'; p.eyes = 'wide';
      await wait(220, g);
      if (gear?.aerial) await duck(g, gear.aerial);
      me.napGear = null;
      p.eyes = 'left'; await wait(240, g); p.eyes = 'right'; await wait(240, g);
      p.variant = null;
    },
    cutShort(me) {
      for (const o of Object.values(me.napGear || {})) if (o) props.delete(o);
      me.pose.variant = null;
    },
  },
};
