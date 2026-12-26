// An egg isn't made for walking. Humpty Dumpty rocks from one foot to the other, and where it is a little farther he tucks everything in and rolls,
// over his blunt end and his pointed one.

import { tick, wait, animate } from '../core.js';
import { walkOn } from '../travel.js';

const FAR = 30;                  // from how far on he rolls (his pixels)

export default {
  label: 'Waddles, rolls',
  async walk(ledge, toX, g, opts) {
    const me = g.me, p = me.pose;
    if (Math.abs(toX - me.x) > FAR * me.s) {
      p.eyes = toX < me.x ? 'left' : 'right'; await wait(140, g);
      if (!(await walkOn(ledge, toX, g, { ...opts, style: 'roll' }))) return false;
      // (Where was up?)
      p.eyes = 'closed';
      await animate(420, g, t => { me.rot = 0.13 * Math.sin(t * 9) * (1 - t); });
      me.rot = 0; p.eyes = 'center';
      return true;
    }
    let done = false, way = 0;
    const walk = walkOn(ledge, toX, g, { ...opts, style: 'walk' }).finally(() => { done = true; }), from = me.x;
    walk.catch(() => {});
    try {
      while (!done) {
        await tick(g);
        if (done) break;
        way = Math.abs(me.x - from) / me.s;
        me.rot = 0.13 * Math.sin(way / 1.5);
      }
      return await walk;
    } finally { me.rot = 0; }
  },
};
