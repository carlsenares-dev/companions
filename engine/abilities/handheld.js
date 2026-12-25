// How the ahuizotl sleeps: flat on his belly, his head on his paws, holding his own hand. It doesn't need as much
// sleep as he does. Now and then it lets go, pats him on the head, and lies down again.

import { wait, animate, lerp, clamp, easeInOut } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { changesBy } from '../changes.js';
import { strike, onFeet } from './catposes.js';
import { onFours } from './bluedye.js';
import { tailHand, goes, goesHome } from './tailhand.js';

const EVERY = 7000, PATS = 2600;             // ms from one time to the next, and how long it takes
const hands = new WeakMap();
const paw = me => ({ x: me.x + me.face * 1.5 * me.s, y: me.y - 3 * me.s, rot: me.face * Math.PI / 2 });
const overHead = (me, up) => ({ x: me.x + me.face * 3.5 * me.s, y: me.y - (11 + up) * me.s, rot: me.face * Math.PI });
const breathes = now => Math.sin(now / 950) > 0.4;
// How far into its pats the hand is, ms (it lies still up to 0). me.napFrom: since when he sleeps.
const patting = (me, now) => (now - me.napFrom) % EVERY - (EVERY - PATS);
const mix = (a, b, k) => ({ x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k), rot: lerp(a.rot, b.rot, k) });

export default {
  label: 'Sleeps holding his own hand',
  sleep: {
    zeds: me => ({ x: me.x + me.face * 6.5 * me.s, y: me.y - 11 * me.s }),
    async fallAsleep(g) {
      const me = g.me, p = me.pose, dir = me.face || 1;
      p.sit = false;
      setShape(me, 'side', 'side', dir);
      await wait(350, g);
      p.eyes = 'closed';
      await wait(250, g);
      strike(me, 'nap', dir);
      p.eyes = 'closed'; p.variant = 'nap';
      pulse(me, 'sideSquash');
      const hand = tailHand(me, { front: true });
      hands.set(me, hand);
      Object.assign(hand, { x: me.x - dir * 11 * me.s, y: me.y - 4 * me.s });
      await wait(300, g);
      await goes(g, hand, paw(me), 800, { rot: paw(me).rot });
      me.napFrom = null;
      changesBy(hand, now => (me.napFrom && patting(me, now) > 0 ? now : breathes(now)));
    },
    sleeping(me, now) {
      me.napFrom ??= now;
      const hand = hands.get(me); if (!hand) return;
      const t = patting(me, now), a = paw(me);
      let q = a;
      if (t > 0) {                                              // up, three pats, and down
        const k = t < 700 ? easeInOut(t / 700) : t > PATS - 700 ? easeInOut(clamp((PATS - t) / 700, 0, 1)) : 1;
        const pat = k === 1 ? 2.5 * Math.abs(Math.cos((t - 700) / 1200 * Math.PI * 3)) : 2.5;
        q = mix(a, overHead(me, pat), k);
        if (k < 1) q.y -= Math.sin(Math.PI * k) * 5 * me.s;
      }
      Object.assign(hand, q);
      const rows = me.design.body.side.variants.nap.art;          // breathing
      me.shape = { bw: rows[0].length, bh: rows.length - (breathes(now) ? 1 : 0), leg: 0 };
      me.target = { ...me.shape, view: 'side', face: me.face };
    },
    // Cut short (picked up, clicked), his hand is his tail again.
    cutShort(me) { hands.get(me)?.end(); hands.delete(me); delete me.napFrom; },
    async wakeUp(g) {
      const me = g.me, p = me.pose, hand = hands.get(me);
      hands.delete(me); delete me.napFrom;
      try {
        if (hand) {
          // Time to get up.
          const q = overHead(me, 2.5);
          await goes(g, hand, q, 420, { rot: q.rot, look: 'point', arc: 3 });
          for (let k = 0; k < 2; k++) { await animate(200, g, t => { hand.y = q.y + 3 * me.s * Math.sin(Math.PI * t); }); await wait(120, g); }
        }
        onFeet(me);
        p.eyes = 'wide'; await wait(350, g);
        p.eyes = 'center';
        if (hand) await goesHome(g, hand, 380);
      } finally { hand?.end(); }
      onFours(me, 'side', me.face); setShape(me, 'normal', 'front');
      await wait(200, g);
    },
  },
};
