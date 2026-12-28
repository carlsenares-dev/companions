// A screen saver sleeps by stopping (Corner): it sets off on a diagonal as always, and halfway up it
// just stops, in the middle of the air, shuts its eyes and dims. Nothing about it moves until it
// wakes; then it goes on the way it was going, as if nothing had been, and comes down.

import { napTint, endDrawing } from './temporary.js';
import { wait, animate, clamp } from '../core.js';
import { setShape, heightOf } from '../companion.js';
import { standHere } from '../acts.js';
import { baseOf } from '../travel.js';
import { props } from '../stage.js';
import { dim } from './sleepmode.js';
import { nextColor, lightUp } from './edgecolors.js';

const HIGH = 5;                  // how far up it gets (its pixels), and as far along
const naps = new WeakMap();


export default {
  label: 'Mid-air nap',
  sleep: {
    cutShort: endDrawing,
    async fallAsleep(g) {
      const me = g.me, s = me.s, p = me.pose;
      standHere(me);
      setShape(me, 'normal', 'front');
      const base = me.anchor && baseOf(me.anchor), q = base?.geom();
      // Up and along, where there's room for both and to come down again on the other side.
      const high = q ? clamp(Math.min(HIGH, (q.room == null ? Infinity : (q.room - heightOf(me)) / s), (q.y - heightOf(me)) / s), 0, HIGH) * s : 0;
      const fits = way => q && me.x + way * 2 * high >= q.x1 + 7 * s && me.x + way * 2 * high <= q.x2 - 7 * s, way = fits(1) ? 1 : fits(-1) ? -1 : 0;
      const nap = { kind: 'stopnap', redraw: 'still', owner: me, draw() {}, way, high: way ? high : 0, dx: me.anchor?.dx ?? 0, level: 0 };
      naps.set(me, nap);
      props.add(nap);
      p.eyes = way < 0 ? 'left' : 'right';
      await wait(250, g);
      if (nap.high) await animate(420, g, t => { me.jump = nap.high * t; me.anchor.dx = nap.dx + way * nap.high * t; });
      // It stops, dead. (It's dimmed only while the nap is on stage, so one cut short leaves it bright.)
      p.eyes = 'center';
      await wait(500, g);
      p.eyes = 'closed';
      napTint(me, c => (props.has(nap) ? dim(c, nap.level) : c));
      await animate(700, g, t => { nap.level = 0.8 * t; });
    },
    zeds: me => ({ x: me.x + 5 * me.s, y: (me.bbox ? me.bbox.t : me.y - 12 * me.s) + me.s }),
    async wakeUp(g) {
      const me = g.me, nap = naps.get(me);
      naps.delete(me);
      if (nap) await animate(300, g, t => { nap.level = 0.8 * (1 - t); });
      endDrawing(me);
      if (!nap) return;
      props.delete(nap);
      me.pose.eyes = nap.way < 0 ? 'left' : 'right';
      // On it goes, down the other side.
      if (nap.high && me.anchor) {
        await animate(420, g, t => { me.jump = nap.high * (1 - t); me.anchor.dx = nap.dx + nap.way * nap.high * (1 + t); });
        me.jump = 0;
        nextColor(me); lightUp(me, 'b');
      }
    },
  },
};
