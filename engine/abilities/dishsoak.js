// How the kappa sleeps: in a small pond of his own, up to the beak, with a slice of cucumber on each eye. The
// slices are his breakfast. Where there's no room for a pond he sits down where he is, slices and all.

import { wait, animate } from '../core.js';
import { props } from '../stage.js';
import { pond, pondRoom, walkOver, rise, sink, inWater, waterLine, waterOf } from './pond.js';
import { splash, bubbles } from './water.js';
import { onFours } from './bluedye.js';
import { slicesProp, dishAt } from './kappadish.js';
import { eatSlices } from './cucumberlove.js';

const R = 13, UNDER = 6;         // his pond's size, and how many rows of him are under water
const naps = new WeakMap();      // the pond he sleeps in, the slices, and the height he's at

const seated = me => { Object.assign(me.pose, { variant: null, legs: 'none' }); me.view = 'front'; me.shape = { ...me.shapes.normal, leg: 0 }; me.target = { ...me.shape, view: 'front', face: me.face }; };

export default {
  label: 'Sleeps in a pond, a slice of cucumber on each eye',
  sleep: {
    zeds: me => { const q = dishAt(me); return { x: q.x + 4 * me.s, y: q.y - me.s }; },
    async fallAsleep(g) {
      const me = g.me, p = me.pose, s = me.s;
      p.sit = false;
      onFours(me);
      const room = me.anchor?.rest === 'stand' ? pondRoom(me, R) : null;
      const nap = { water: null, slices: null, h: 0, at: 0 };
      naps.set(me, nap);
      if (room && await walkOver(g, room.ledge, room.x)) {
        onFours(me);
        nap.water = pond(me, room.ledge, me.x, { r: R, look: 'pond' });
        await rise(g, nap.water);
      }
      p.eyes = 'closed';
      const w = nap.water;
      await animate(300, g, t => { me.jump = 4 * 4 * s * t * (1 - t); });
      seated(me); p.eyes = 'closed';
      if (w) {
        splash(me, me.x, waterLine(w), waterOf(w), 0.7);
        nap.h = inWater(me, w, UNDER);
        await animate(500, g, t => { me.jump = 3 * s + (nap.h - 3 * s) * t; });
      }
      me.jump = nap.h;
      await wait(300, g);
      nap.slices = slicesProp(me);
      await animate(360, g, t => { nap.slices.off.forEach(q => { q.r = 5 * (1 - t) - 4 * 5 * t * (1 - t); }); });
      nap.slices.off.forEach(q => { q.r = 0; });
      p.variant = 'smile';
    },
    // He goes up and down a little on the water, and now and then a bubble comes up.
    sleeping(me, now) {
      const nap = naps.get(me); if (!nap) return;
      me.jump = nap.h + (nap.water ? Math.round(0.5 + 0.5 * Math.sin(now / 900)) * me.s : 0);
      if (nap.water && now > nap.at) { nap.at = now + 2600; bubbles(me, me.x + 5 * me.s, waterLine(nap.water), waterOf(nap.water), 3, 9); }
    },
    async wakeUp(g) {
      const me = g.me, p = me.pose, nap = naps.get(me);
      naps.delete(me);
      try {
        if (!nap) return;
        p.variant = null;
        await wait(300, g);
        if (nap.slices) await eatSlices(g, nap.slices);
        p.eyes = 'center';
        if (nap.water) {
          splash(me, me.x, waterLine(nap.water), waterOf(nap.water), 0.5);
          const h = me.jump;
          await animate(320, g, t => { me.jump = h * (1 - t) + 4 * 6 * me.s * t * (1 - t); });
          me.jump = 0;
          onFours(me);
          await sink(g, nap.water);
        }
      } finally {
        if (nap?.slices) props.delete(nap.slices);
        if (nap?.water) props.delete(nap.water);
        me.jump = 0;
        onFours(me); p.eyes = 'center';
      }
      await wait(150, g);
    },
  },
};
