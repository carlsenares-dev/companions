// Snoring paper, a waste-paper basket's way of sleeping: it settles down with its eyes shut, and with
// every snore a scrap of paper floats up out of its open top on the breath out and sinks back in
// on the breath in. Waking with a start, it coughs the scrap out and away.
//
// The scrap is drawn behind it, so it disappears into its top as it sinks back in.

import { wait } from '../core.js';
import { pulse } from '../companion.js';
import { props } from '../stage.js';
import { changesBy } from '../changes.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';
import { mouthOf, PAPER_BITS } from './burp.js';

const SCRAP = [[0, -1, '#F4F4EE'], [1, -1, '#FFFFFF'], [0, 0, '#C9C9BF'], [1, 0, '#F4F4EE']];
const SNORE = 2600;                   // ms from one snore to the next
const naps = new WeakMap();

// How high the scrap floats over its top now (its pixels): up and down once a snore, a little sway.
const lift = now => { const k = (now % SNORE) / SNORE; return Math.max(0, Math.sin(k * Math.PI * 2)) * 5; };

export default {
  label: 'Snores paper',
  sleep: {
    async fallAsleep(g) {
      const me = g.me, p = me.pose;
      Object.assign(p, { variant: null, eyes: 'closed' });
      pulse(me, 'squash');
      await wait(300, g);
      const scrap = { kind: 'scrap', owner: me };
      scrap.draw = now => {
        if (!me.sleeping) return;
        const m = mouthOf(me), up = lift(now), sway = Math.sin(now / 300) * up * 0.3;
        blit(SCRAP, m.x - me.s + sway * me.s, m.y + (1 - up) * me.s, me.s, now, null);
      };
      changesBy(scrap, now => (lift(now) > 0 ? now : 0));
      naps.set(me, scrap);
      props.add(scrap);
    },
    async wakeUp(g) {
      const me = g.me, s = me.s, scrap = naps.get(me);
      naps.delete(me);
      props.delete(scrap);
      // A start, and out flies the scrap.
      me.pose.eyes = 'wide';
      pulse(me, 'stretch');
      const m = mouthOf(me);
      fx.burst(m.x, m.y - 2 * s, s, PAPER_BITS, 6, 9, 30, 500);
      await wait(350, g);
    },
  },
};
