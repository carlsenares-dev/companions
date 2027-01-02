// How the Tin Woodman spends the night: standing, because he says he doesn't sleep. He looks straight ahead for a while to prove it. Then
// he sleeps. The dew settles on him, and hour by hour he rusts a little more. In the morning he can move nothing but his eyes. So
// he creaks and creaks until one arm is loose, and that one has the oil can.

import { clockNow } from '../clock.js';
import { animate, easeInOut, lerp, wait } from '../core.js';
import { setShape } from '../companion.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { OIL, RUSTED, axeProp, canProp, drip, picksUp, putsDown, rust, shoulder, squeaks } from './tinparts.js';

const HOUR = 9000;                               // after so long he has rusted one step further

// Everything of the night away, and he is as he was.
function put(me) {
  const o = me.napGear;
  me.napGear = null;
  props.delete(o?.axe); props.delete(o?.can);
  rust(me, 0);
  shoulder(me);
  me.pose.armL = 'side';
}
const rusted = o => (o?.from ? Math.min(RUSTED, Math.floor((clockNow() - o.from) / HOUR)) : 0);

export default {
  label: 'Rusts overnight',
  sleep: {
    zeds: me => ({ x: me.x + (me.napGear?.axe?.side > 0 ? -5 : 2) * me.s, y: me.y - 17 * me.s }),
    async fallAsleep(g) {
      const me = g.me, p = me.pose;
      standHere(me);
      setShape(me, 'normal', 'front');
      const o = me.napGear = { axe: axeProp(me), can: null, from: 0, shown: 0 };
      await putsDown(g, o.axe);
      // Wide awake, as anybody can see.
      p.eyes = 'center';
      await wait(900, g);
      for (const [eyes, ms] of [['down', 260], ['center', 620], ['down', 520], ['center', 380], ['down', 800]]) { p.eyes = eyes; await wait(ms, g); }
      p.eyes = 'closed';
      o.from = clockNow();
    },
    sleeping(me) {
      const o = me.napGear, n = rusted(o);
      if (!o || n === o.shown) return;
      o.shown = n;
      rust(me, n);
    },
    async wakeUp(g) {
      const me = g.me, p = me.pose, o = me.napGear, s = me.s;
      if (!o) return;
      let n = o.shown;
      o.from = 0;
      p.eyes = 'wide';
      await wait(300, g);
      if (n) {
        // Nothing moves but these.
        for (const eyes of ['left', 'right']) { p.eyes = eyes; await wait(260, g); }
        const way = o.axe.side > 0 ? -1 : 1, arm = way > 0 ? 'armR' : 'armL';
        for (const k of [0.3, 0.8, 1.5]) {
          const was = typeof p[arm] === 'number' ? p[arm] : 0;
          squeaks(me, me.x + way * 7 * s, me.y - 6 * s);
          await animate(110, g, t => { p[arm] = lerp(was, k, t); me.rot = way * 0.035 * Math.sin(Math.PI * t); });
          await wait(110, g);
        }
        // And that one has the can.
        const can = o.can = canProp(me);
        Object.assign(can, { x: way * 9, y: -6, way: -way });
        await animate(240, g, t => { const k = easeInOut(t); p[arm] = lerp(1.5, 2.3, k); can.y = lerp(-6, -12, k); can.angle = 0.5 * k; });
        while (n > 0) {
          await drip(g, can, () => ({ x: me.x + way * 2 * s, y: me.y - 9 * s }));
          rust(me, --n);
          await wait(90, g);
        }
        props.delete(can); o.can = null;
        fx.burst(me.x, me.y - 8 * s, s, OIL, 7, 8, 14, 420);
        p.eyes = 'closed';
        p[arm] = 'side';
        await wait(260, g);
      }
      p.eyes = 'center';
      await picksUp(g, o.axe);
      put(me);
    },
    cutShort: put,
  },
};
