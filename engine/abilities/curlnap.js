// A pig's nap: a heap of straw rustles up under it and it flops down side-on, snout in the straw, a
// snore bubble at its nose. Its curly tail sleeps too, in its own way: with every breath in it slowly
// uncurls until it's straight, and with every breath out, boing, it's a curl again.

import { wait, animate, chance, easeOut } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { baseOf } from '../travel.js';
import { props } from '../stage.js';
import { changesBy } from '../changes.js';
import * as fx from '../particles.js';
import { nestProp, flurry } from './nest.js';
import { snoreBubble, popBubble, bodyPoint } from './snooze.js';

export const STRAW = ['#F2D06B', '#E3B84C', '#F8E08E', '#CF9F3A', '#FBE9A8'];
const BREATH = 2600;             // ms from one breath to the next (the snore bubble's)
const naps = new WeakMap();

// How far into a breath it is (0..1), its tail then, and whether that has just curled up: then it quivers.
const breathAt = (t0, now) => ((now - t0) % BREATH) / BREATH;
const tailAt = k => (k < 0.3 ? null : k < 0.5 ? 'tailhalf' : k < 0.88 ? 'tailout' : k < 0.93 ? 'tailhalf' : null);
const quivers = k => k >= 0.93 || k < 0.06;

export default {
  label: 'Naps in the straw, its tail uncurling',
  sleep: {
    zeds: me => { const q = bodyPoint(me, [11, 0]); return { x: q.x, y: q.y - me.s }; },
    async fallAsleep(g) {
      const me = g.me, p = me.pose, s = me.s, base = me.anchor && baseOf(me.anchor);
      if (!base?.geom()) return;
      const nest = nestProp(me, STRAW, { ledge: base, x: me.x, w: 22, h: 3, s });
      naps.set(me, { nest, t0: 0 });
      flurry(nest, STRAW, 6);
      await animate(500, g, t => { nest.grown = easeOut(t); });
      setShape(me, 'side', 'side', chance(0.5) ? 1 : -1);
      await wait(360, g);
      // Down it flops.
      p.legs = 'none';
      setShape(me, 'sideLie', 'side', me.face);
      pulse(me, 'sideSquash');
      flurry(nest, STRAW, 12);
      p.eyes = 'closed';
      await wait(420, g);
      const t0 = naps.get(me).t0 = snoreBubble(me).t0;
      changesBy(nest, now => { const k = breathAt(t0, now); return quivers(k) ? now : tailAt(k); });
    },
    sleeping(me, now) {
      const nap = naps.get(me);
      if (!nap) return;
      const k = breathAt(nap.t0, now);
      nap.nest.breath = 0.5 + 0.5 * Math.sin(k * 2 * Math.PI);
      me.pose.variant = tailAt(k);
      me.pose.tail = quivers(k) ? 0.22 * Math.sin(now / 24) : 0;
    },
    async wakeUp(g) {
      const me = g.me, p = me.pose, nap = naps.get(me);
      popBubble(me);
      Object.assign(p, { variant: 'tailout', tail: 0, eyes: 'wide' });
      await wait(260, g);
      Object.assign(p, { variant: null, legs: 'stand' });
      setShape(me, 'side', 'side', me.face);
      await wait(260, g);
      if (nap) {
        flurry(nap.nest, STRAW, 8);
        await animate(300, g, t => { nap.nest.grown = 1 - t; });
        props.delete(nap.nest);
        naps.delete(me);
      }
      fx.star(me.x - me.face * 9 * me.s, me.y - 8 * me.s, 380);
      setShape(me, 'normal', 'front');
      await wait(200, g);
    },
  },
};
