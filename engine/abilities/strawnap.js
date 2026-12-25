// Sleeping like a broody hen: straw rustles up into a nest, she steps in, shuffles down and fluffs
// herself up into a ball, and she isn't alone in there: a chick or two peek out from under her
// feathers now and then, and go back in. Waking, she gets up, and straw flies.

import { clockNow } from '../clock.js';
import { wait, animate, rand, chance, clamp, easeOut } from '../core.js';
import { baseOf } from '../travel.js';
import { props } from '../stage.js';
import { changesBy, setTo } from '../changes.js';
import { nestProp, flurry } from './nest.js';
import { ownLook, plainLook } from './ownlook.js';
import { chickProp } from './chick.js';

const STRAW = ['#F2D27A', '#E3B94F', '#FBE6A6', '#C99A35', '#F7DE92'];
const PEEK = 2600;                           // ms a chick is out
const OUT = 8;                               // how many rows of it show when it's out
const naps = new WeakMap();

// How many rows of a chick show, `ms` into its look out: out, a look round, and in again.
const outAt = ms => Math.round(OUT * clamp(Math.min(ms / 260, (PEEK - ms) / 260), 0, 1));
// Whether it looks the other way then, and whether she has breathed in.
const turned = ms => ms > PEEK * 0.45 && ms < PEEK * 0.7;
const breathes = now => Math.sin(now / 900) > 0.3;

export default {
  label: 'Sleeps fluffed up on a nest of straw',
  sleep: {
    async fallAsleep(g) {
      const me = g.me, p = me.pose, s = me.s, base = me.anchor && baseOf(me.anchor);
      if (!base?.geom()) return;
      // The chicks are there first, so the straw and she cover them.
      const chicks = [-1, 1].map(side => chickProp(me, { x: me.x + side * 7.5 * s, y: me.y - 2 * s, face: side, rows: 0, shell: chance(0.3) }));
      const nest = nestProp(me, STRAW, { ledge: base, x: me.x, w: 22, h: 4, s });
      const nap = { nest, chicks, next: clockNow() + 1800, out: -1, since: 0 };
      naps.set(me, nap);
      const picture = now => (nap.out < 0 ? `${breathes(now)}|${now > nap.next}` : `${breathes(now)}|${outAt(now - nap.since)}|${turned(now - nap.since)}`);
      for (const chick of chicks) changesBy(chick, now => setTo(picture, now));
      flurry(nest, STRAW, 6);
      await animate(650, g, t => { nest.grown = easeOut(t); });
      p.sit = false;
      p.legs = 'none';
      ownLook(me, 'brood', { view: 'front' });
      flurry(nest, STRAW, 5);
      // She shuffles down into it.
      await animate(900, g, t => { me.rot = 0.05 * Math.sin(t * Math.PI * 6) * (1 - t); me.jump = 2 * s * (1 - t); });
      me.rot = 0; me.jump = 0;
      p.eyes = 'closed';
      await wait(300, g);
    },
    sleeping(me, now) {
      const nap = naps.get(me);
      if (!nap) return;
      nap.nest.breath = 0.5 + 0.5 * Math.sin(now / 900);
      me.jump = breathes(now) ? me.s : 0;                    // breathing slowly
      if (nap.out < 0) {
        if (now > nap.next) Object.assign(nap, { out: Math.floor(rand(0, 2)), since: now });
        return;
      }
      const chick = nap.chicks[nap.out], ms = now - nap.since;
      chick.rows = outAt(ms);
      chick.up = chick.rows - OUT;                           // it comes up from under the straw
      chick.face = turned(ms) ? -chick.faceOut : chick.faceOut ?? (chick.faceOut = chick.face);
      if (ms >= PEEK) { chick.rows = 0; chick.face = chick.faceOut; Object.assign(nap, { out: -1, next: now + rand(1500, 4500) }); }
    },
    async wakeUp(g) {
      const me = g.me, p = me.pose, nap = naps.get(me);
      naps.delete(me);
      p.eyes = 'center';
      await wait(300, g);
      if (nap) {
        for (const chick of nap.chicks) props.delete(chick);
        flurry(nap.nest, STRAW, 9);
      }
      me.jump = 0;
      plainLook(me);
      if (nap) {
        await animate(320, g, t => { nap.nest.grown = 1 - t; });
        props.delete(nap.nest);
      }
      await wait(150, g);
    },
  },
};
