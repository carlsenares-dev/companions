// The sleeper (Yoyo's sleep): what yo-yo players call it when a yo-yo spins on at the end of its
// string. It throws its finger loop up into the air, drops off the end of its string and hangs
// there just over the ground, spinning fast, then slower and slower as it falls asleep, and turns
// gently all through its nap, the string trembling a little. Awake, it spins up, climbs its string
// and lands upright.

import { animate, wait, lerp } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { stringProp, unwind, throwLoop, windIn, sleeper, upright, rewound } from './yoyostring.js';

const HIGH = 25;                 // how high over the ground the loop holds, its pixels
const HANG = 2;                  // how far over the ground it hangs
const TURN = 5200;               // ms for a turn, asleep

export default {
  label: 'Sleeps spinning on its string',
  sleep: {
    zeds: me => ({ x: me.x + 6 * me.s, y: me.y - me.jump - 13 * me.s }),
    async fallAsleep(g) {
      const me = g.me, s = me.s;
      setShape(me, 'normal', 'front');
      await wait(160, g);
      const str = stringProp(me, () => ({ x: me.x, y: me.y - HIGH * s }));
      str.reach = 0;
      me.sleepString = { str, last: 0 };
      unwind(me);
      await throwLoop(g, str);
      // Up to the loop and down again to the end of the string.
      await animate(260, g, t => { me.jump = 8 * s * Math.sin(t * Math.PI / 2); me.rot += 0.3; });
      await animate(240, g, t => { me.jump = lerp(8, HANG, t * t) * s; me.rot += 0.5; });
      await sleeper(g, 1700, { from: 4.5, to: 0.3 });
    },
    sleeping(me, now) {
      const nap = me.sleepString;
      if (!nap) return;
      me.jump = (HANG + 0.5 * Math.sin(now / 1100)) * me.s;
      if (nap.last) me.rot += (Math.min(60, now - nap.last) / TURN) * 2 * Math.PI;
      nap.last = now;
    },
    async wakeUp(g) {
      const me = g.me, s = me.s, str = me.sleepString?.str;
      me.sleepString = null;
      unwind(me);
      await sleeper(g, 420, { from: 0.5, to: 4 });
      const j = me.jump;
      await animate(260, g, t => { me.jump = lerp(j, 9 * s, t); me.rot += 0.4; });
      if (str) { await windIn(g, str, 130); props.delete(str); }
      await animate(190, g, t => { me.jump = 9 * s * (1 - t * t); me.rot += 0.3; });
      me.jump = 0;
      fx.burst(me.x, me.y, s, ['#E9E2D8', '#D8CFC2'], 5, 5, 0, 280);
      await upright(g);
      rewound(me);
      pulse(me, 'squash');
      await wait(120, g);
    },
  },
};
