// Sleeping like a sloth, hugging its branch: it climbs its vines up under something close above it
// (a window's bottom edge, a title bar: hang.js), takes hold and curls up there (its "hug" look:
// feet pulled up, claws hooked round), swaying ever so slightly as it breathes. Waking, it hangs
// by its arms again, stretches, and lowers itself back down. With nothing to hang under close by,
// it sleeps where it is, hugging itself snug (its "snug" look: arms wrapped round its middle).

import { wait } from '../core.js';
import { spotPoint, pulse } from '../companion.js';
import { travelTo, baseOf } from '../travel.js';
import { hangAbove, climbUp, climbDown, hangUnder, standLook } from './liana.js';

const hanging = me => me.anchor?.rest === 'hang';

export default {
  label: 'Hanging nap',
  hangs: true,                                  // (the gallery gives it something to hang from)
  sleep: {
    async fallAsleep(g) {
      const me = g.me, spot = hangAbove(me, 120 * me.s), base = me.anchor && baseOf(me.anchor), q = base?.geom(), pt = spot && spotPoint(me, spot);
      if (pt && q) {
        const trip = await travelTo({ ledge: base, dx: pt.x - q.x1, rest: 'stand' }, g, 'walk');
        if (trip !== 'refused') await climbUp(g, spot);
      }
      if (hanging(me)) hangUnder(me, 'hug');
      else { Object.assign(me.pose, { variant: 'snug', armL: 'none', armR: 'none' }); pulse(me, 'squash'); }
      await wait(300, g);
    },
    // Hanging, it sways a little with its breathing.
    sleeping(me, now) { if (hanging(me)) me.rot = Math.sin(now / 1500) * 0.035; },
    // Its z's rise from beside its head.
    zeds: me => (me.bbox ? { x: me.bbox.r - 3 * me.s, y: me.bbox.t + (hanging(me) ? 7 : 3) * me.s } : null),
    async wakeUp(g) {
      const me = g.me;
      if (hanging(me)) {
        hangUnder(me, 'hang');
        await wait(600, g);
        await climbDown(g);
      } else {
        standLook(me);
        pulse(me, 'stretch');
        await wait(450, g);
      }
    },
  },
};
