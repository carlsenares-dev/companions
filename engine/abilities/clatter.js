// Clattering along, as Krampus walks: side-on on heavy hooves, bobbing with every step (the walk of
// patter.js), and with every other step the chain round his middle clanks and now and then a bell
// rings.

import { tick, chance } from '../core.js';
import { bobWalk } from './patter.js';
import { clank } from './chainrattle.js';

export default {
  label: 'Clatters along',
  async walk(ledge, toX, g, opts) {
    const me = g.me;
    if (Math.abs(toX - me.x) < 0.5) return !!ledge.geom();      // already there
    let done = false, steps = 0;
    const walk = bobWalk(ledge, toX, g, opts, 0.8).finally(() => { done = true; });
    walk.catch(() => {});
    while (!done) {
      await tick(g);
      const k = Math.floor((me.pose.stride || 0) / Math.PI);   // (a full stride every two steps)
      if (k > steps) { steps = k; clank(me, { notes: chance(0.3) ? 1 : 0, links: 2 }); }
    }
    return walk;
  },
};
