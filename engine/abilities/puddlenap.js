// Asleep as a puddle (a slime): it lets go of its shape and lies there flat, eyes shut, its find
// floating about on top of it like a boat on a pond, and a bubble of goo swells and shrinks as it
// breathes. When it wakes the bubble pops, the find sinks back in, and it wells up again.

import { clockNow } from '../clock.js';
import { wait, animate, lerp, easeOut } from '../core.js';
import { setShape } from '../companion.js';
import { props } from '../stage.js';
import { changesBy } from '../changes.js';
import { blit } from '../pixels.js';
import { melt, wellUp, drops, findOf, show, thingProp, bubblePx, tummy } from './goo.js';

const BREATH = 3000;             // ms
const naps = new WeakMap();
// How large its bubble is at a time (none up to 1), and how high its find floats (its pixels).
const sizeAt = (nap, now) => 0.8 + 2.4 * Math.max(0, Math.sin(((now - nap.t0) % BREATH) / BREATH * Math.PI * 2 - 0.5));
const highAt = (nap, now) => (Math.sin((now - nap.t0) / 1000 * 2.1) > 0 ? 4 : 3);

export default {
  label: 'Puddle nap',
  sleep: {
    cutShort(me) {
      const nap = naps.get(me);
      if (nap) show(me, nap.name);
      naps.delete(me);
    },
    zeds: me => ({ x: me.x + 7 * me.s, y: me.y - 8 * me.s }),
    async fallAsleep(g) {
      const me = g.me, p = me.pose, s = me.s, name = findOf(me);
      p.sit = false;
      setShape(me, 'normal', 'front');
      p.eyes = 'closed';
      await wait(200, g);
      const from = tummy(me), nap = { name, thing: null, bubble: null, t0: clockNow() };
      naps.set(me, nap);
      if (name !== 'none') {
        show(me, 'none');
        me.find = name;                                   // (still its find, only out on top)
        nap.thing = thingProp(me, name, { x: from.x, y: from.y + 2 * s });
      }
      const down = melt(g, 800);
      down.catch(() => {});
      if (nap.thing) await animate(800, g, t => { nap.thing.x = lerp(from.x, me.x, t); nap.thing.y = lerp(from.y + 2 * s, me.y - 4 * s, easeOut(t)); });
      await down;
      nap.t0 = clockNow();
      nap.bubble = { kind: 'goobubble', owner: me, drawFront(now) {
        const r = sizeAt(nap, now);
        if (r > 1) blit(bubblePx(r), me.x + 5 * me.s, me.y - (3 + r) * me.s, me.s, now, me.look);
      } };
      changesBy(nap.bubble, now => (sizeAt(nap, now) > 1 ? now : highAt(nap, now)));
      props.add(nap.bubble);
      if (nap.thing) nap.thing.redraw = () => me.sleeping && 'calm';      // (quicker while it's moved quicker)
    },
    // Its find drifts to and fro on it, bobbing.
    sleeping(me, now) {
      const nap = naps.get(me);
      if (!nap?.thing) return;
      const t = (now - nap.t0) / 1000, s = me.s;
      nap.thing.x = me.x + Math.sin(t * 0.7) * 3 * s; nap.thing.y = me.y - highAt(nap, now) * s;
    },
    async wakeUp(g) {
      const me = g.me, p = me.pose, nap = naps.get(me);
      try {
        if (nap?.bubble) { drops(me, me.x + 5 * me.s, me.y - 6 * me.s, 5); props.delete(nap.bubble); }
        p.eyes = 'wide';
        await wait(350, g);
        if (nap?.thing) {
          const y = nap.thing.y;
          await animate(260, g, t => { nap.thing.y = y + 4 * me.s * t; nap.thing.alpha = 1 - t; });
          props.delete(nap.thing); nap.thing = null;
        }
        if (nap) show(me, nap.name);
        await wellUp(g);
      } finally {
        if (nap) {
          for (const o of [nap.thing, nap.bubble]) if (o) props.delete(o);
          show(me, nap.name);
          naps.delete(me);
        }
        p.variant = null;
        setShape(me, 'normal', 'front');
      }
    },
  },
};
