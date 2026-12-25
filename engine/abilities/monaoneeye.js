// She sleeps where paintings sleep, on the wall, and in the picture it is night, too. But one eye has to stay on duty. When the pointer
// comes by it opens, follows it for a moment, and shuts again. Now and then it has a look by itself.

import { wait, animate, easeInOut, rand } from '../core.js';
import { setShape, snapShape } from '../companion.js';
import { restingFor, pointerAt, distanceTo } from '../pointer.js';
import { hangUp, comeDown, takeDown, FRAME, UNDER } from './monaparts.js';

const NEAR = 90;                 // from how far away the pointer has it open (her pixels)

export default {
  label: 'Sleeps with one eye open',
  sleep: {
    zeds: me => ({ x: me.x + 5 * me.s, y: me.y - me.jump - (FRAME + UNDER + 2) * me.s }),
    async fallAsleep(g) {
      const me = g.me, p = me.pose;
      if (me.anchor && me.anchor.rest !== 'stand') { me.anchor.rest = 'stand'; p.sit = false; }
      me.rot = 0; setShape(me, 'normal', 'front'); snapShape(me);
      Object.assign(p, { variant: null, eyes: 'center', legs: 'stand' });
      const wall = await hangUp(g);
      me.napGear = { wall, next: 0, open: 0 };
      await animate(1200, g, t => { wall.night = easeInOut(t); });
      p.eyes = 'closed'; await wait(500, g);
      // (Oh, and the eye.)
      p.variant = 'doze'; me.peeks = 1; p.eyes = 'left'; await wait(420, g); p.eyes = 'right'; await wait(420, g);
      p.eyes = 'closed'; await wait(300, g);
    },
    sleeping(me, now) {
      const gear = me.napGear, p = me.pose;
      if (!gear) return;
      p.breath = false;                                        // (a frame doesn't breathe)
      gear.next ||= now + rand(3500, 6000);
      if (now > gear.next) { gear.open = now; gear.next = now + rand(8000, 15000); }
      const near = pointerAt() && restingFor() < 1500 && distanceTo(me) < NEAR * me.s, t = now - gear.open, own = t < 1500;
      p.variant = near || own ? 'doze' : null;
      me.peeks = 1;
      p.eyes = near ? 'center' : own ? (t < 750 ? 'left' : 'right') : 'sleep';
      me.rotAround = 'top';
      me.rot = gear.wall.tilt = 0.022 * Math.sin(now / 1400);
    },
    async wakeUp(g) {
      const me = g.me, p = me.pose, wall = me.napGear?.wall;
      p.variant = null; p.eyes = 'closed';
      me.rot = 0;
      if (!wall) { takeDown(me, null); return; }
      wall.tilt = 0;
      await animate(700, g, t => { wall.night = 1 - easeInOut(t); });
      p.eyes = 'center'; await wait(250, g);
      await comeDown(g, wall);
      me.napGear = me.peeks = null;
    },
    cutShort(me) {
      takeDown(me, me.napGear?.wall);
      me.pose.variant = me.peeks = null;
    },
  },
};
