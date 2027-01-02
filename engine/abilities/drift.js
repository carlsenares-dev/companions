// Dozing afloat, like a whale asleep in the sea (Moby Dock): it settles a little lower and rests
// there with its eyes shut, rising and sinking slowly as it breathes, and now and then a bubble
// floats up out of its blowhole ("blowhole": [col, row] in its design). It wakes up with a snort
// of water (see spout.js).

import { animate, rand } from '../core.js';
import { pointOf } from '../companion.js';
import { bubble } from './swim.js';
import { blow } from './spout.js';

const SINK = 1;                  // how much lower it floats asleep, in its pixels

const holeOf = me => pointOf(me, me.design.body.blowhole || [Math.floor(me.design.body.art[0].length / 2), 0]);

export default {
  label: 'Floating nap',
  sleep: {
    cutShort(me) { delete me.nextBubble; },
    // Its z's rise from just over its blowhole, a little ahead of it.
    zeds: me => { const h = holeOf(me); return { x: h.x + me.face * 2 * me.s, y: h.y - 3 * me.s }; },
    async fallAsleep(g) {
      const me = g.me;
      await animate(700, g, t => { me.bob = Math.round(t * SINK * me.s); });
    },
    // Breathing slowly, and a bubble now and then.
    sleeping(me, now) {
      const s = me.s;
      me.bob = Math.round((SINK + 0.6 * Math.sin(now / 1300)) * s);
      if (now > (me.nextBubble || 0)) {
        if (me.nextBubble) { const h = holeOf(me); bubble(h.x, h.y - s, s, Math.random() < 0.6); }
        me.nextBubble = now + rand(1300, 2600);
      }
    },
    async wakeUp(g) {
      g.me.nextBubble = 0;
      await blow(g, { height: 6, ms: 450, rainbow: false });
    },
  },
};
