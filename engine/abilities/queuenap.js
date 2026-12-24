// Waiting in a queue, a data packet's nap (Packet): it shuts its eyes where it is, first in line, and
// while it dozes little packets of its own kind zip up behind it one after another, take their places
// in the queue and doze off too. Waking, its header lights up (its turn: sent!), and the little ones
// behind it wake and zip off one after another, all gone.

import { clockNow } from '../clock.js';
import { env, wait, rand, clamp } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { standHere } from '../acts.js';
import { baseOf } from '../travel.js';
import { props } from '../stage.js';
import { squish, turn } from './bounce.js';
import { drawMini, lightUp } from './packetparts.js';

const MOST = 3;                  // little packets in the queue, at most
const COME = 450;                // ms one takes to zip up into its place
const naps = new WeakMap();

export default {
  label: 'Waits in a queue',
  sleep: {
    async fallAsleep(g) {
      const me = g.me, p = me.pose, s = me.s;
      standHere(me);
      turn(me, 0);
      setShape(me, 'normal', 'front');
      p.eyes = 'closed';
      squish(me, 1);
      await wait(300, g);
      // The queue forms behind it, on the side with more room, as far as there's room.
      const q = me.anchor ? baseOf(me.anchor).geom() : null, little = Math.max(1, Math.round(s / 2));
      const mw = me.shapes.normal.bw * little, gap = 2 * s, half = (me.shapes.normal.bw * s) / 2;
      const dir = !q || q.x2 - me.x >= me.x - q.x1 ? 1 : -1, slots = [];
      for (let k = 0; k < MOST; k++) {
        const off = dir * (half + gap + k * (mw + gap) + mw / 2), x = me.x + off;
        if (q && (x - mw / 2 < q.x1 + s || x + mw / 2 > q.x2 - s)) break;
        slots.push(off);
      }
      const t0 = clockNow(), comes = [];
      for (let k = 0, t = t0 + 900; k < slots.length; k++, t += rand(1300, 2400)) comes.push(t);
      const nap = { leaveAt: Infinity };
      nap.prop = { kind: 'queue', redraw: now => me.sleeping && now > (comes.at(-1) ?? 0) + COME + 700 && 'calm', owner: me, draw(now) {
        const ctx = env.ctx, base = ctx.globalAlpha;
        slots.forEach((off, k) => {
          const age = now - comes[k];
          if (age < 0) return;
          const u = clamp(age / COME, 0, 1), v = clamp((now - nap.leaveAt - k * 140) / 380, 0, 1);
          const x = me.x + off + dir * ((1 - u) * (1 - u) * 22 + v * v * 26) * s;
          ctx.globalAlpha = base * u * (1 - v);
          const eyes = v > 0 || age < COME + 700 ? 'center' : 'closed';
          drawMini(me, x, me.y, little, now, { eyes, k: Math.sin(now / 1500 + k) > 0.2 && eyes === 'closed' ? 1 : 0 });
        });
        ctx.globalAlpha = base;
      } };
      naps.set(me, nap);
      props.add(nap.prop);
    },
    // It breathes, a row down and up.
    sleeping(me, now) { squish(me, Math.sin(now / 1500) > 0.2 ? 0 : 1); },
    zeds: me => ({ x: me.x + 5 * me.s, y: (me.bbox ? me.bbox.t : me.y - 10 * me.s) + me.s }),
    async wakeUp(g) {
      const me = g.me, nap = naps.get(me);
      naps.delete(me);
      squish(me, 0);
      // Its turn: sent! And the little ones wake and zip off.
      const restore = lightUp(me, 220);
      pulse(me, 'stretch');
      if (nap) {
        nap.leaveAt = clockNow();
        await wait(MOST * 140 + 420, g);
        props.delete(nap.prop);
      }
      restore();
    },
  },
};
