// Dozing off, the Android robot's way: it sits down (on the floor it stays on its feet), shuts its
// eyes, and its antennae droop down over the sides of its head. Now and then, dreaming, one of them
// twitches up and flops back down. Waking, they spring up straight, and then it's itself again.
//
// Its design draws the looks (front and side): "droop", "perk", "tiltL" and "tiltR".

import { clockNow } from '../clock.js';
import { wait, rand, chance } from '../core.js';
import { applyRest, setShape } from '../companion.js';
import { FLOOR } from '../world.js';
import * as fx from '../particles.js';

const DREAM = [2500, 6500];       // ms between twitches while it sleeps
const TWITCH = 240;               // ms an antenna stays up when it twitches

export default {
  label: 'Dozes off, antennae drooping',
  sleep: {
    // Its z's rise from above its head, a little to the side.
    zeds: me => ({ x: me.x + 4 * me.s, y: (me.bbox ? me.bbox.t : me.y - 18 * me.s) + 3 * me.s }),
    async fallAsleep(g) {
      const me = g.me, p = me.pose;
      if (me.anchor?.rest === 'stand' && me.anchor.ledge !== FLOOR) { me.anchor.rest = 'sit'; applyRest(me, me.anchor); }
      else setShape(me, 'normal', 'front');
      p.eyes = 'closed';
      await wait(350, g);
      p.variant = 'droop';
      me.dreamAt = clockNow() + rand(...DREAM);
      await wait(300, g);
    },
    // Dreaming: an antenna twitches up now and then.
    sleeping(me, now) {
      if (now > me.dreamAt) {
        me.pose.variant = chance(0.5) ? 'tiltL' : 'tiltR';
        me.dreamAt = now + rand(...DREAM);
        me.twitchEnd = now + TWITCH;
      } else if (me.twitchEnd && now > me.twitchEnd) {
        me.pose.variant = 'droop';
        me.twitchEnd = 0;
      }
    },
    async wakeUp(g) {
      const me = g.me, p = me.pose;
      me.twitchEnd = 0;
      p.variant = 'perk';
      fx.star(me.x, (me.bbox ? me.bbox.t : me.y - 18 * me.s) - me.s, 380);
      await wait(450, g);
      p.variant = null;
    },
  },
};
