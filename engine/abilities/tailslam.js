// Her tail lashes (Medusa). She turns her back on it, and her snake's tail rises high behind her
// (her side view's "lashup" look) and comes down with a crack ("lashdown"), flat on it, in a cloud
// of dust: once to stun it and once to finish it.
//
// For a design with a tail in its side view and those two looks; it lands about where the tip of
// its tail lies (TIP of its pixels behind its middle).

import { wait, easeOut } from '../core.js';
import { flurry } from './knockback.js';
import { clockNow } from '../clock.js';
import { outline } from '../bodies.js';
import { setShape, pulse } from '../companion.js';
import * as fx from '../particles.js';
import { killMite, miteTo } from '../acts.js';
import { stepUp } from './weapons.js';

const TIP = 6;                   // where the tip of her tail lands, her pixels behind her middle
const DUST = ['#E9E2D8', '#D8CFC2', '#C9BEB0'];

// How far behind her middle her tail lies once it is down, her pixels.
function lies(me, dir) {
  const p = me.pose, now = p.variant;
  p.variant = 'lashdown';
  const ends = [...outline(me, clockNow()).rows.values()].map(([l, r]) => (dir > 0 ? r - me.x : me.x - l));
  p.variant = now;
  return Math.max(...ends) / me.s;
}

export default {
  label: 'Tail slam',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1;
    // Her back to it, it behind her where her tail will come down.
    setShape(me, 'side', 'side', -dir);
    await wait(220, g);
    const coming = miteTo(g, mite, me.x + dir * TIP * s, 480);
    coming.catch(() => {});
    try {
      flurry(g, mite, 340);
      for (let k = 0; k < 2; k++) {
        const last = k === 1;
        // Up goes her tail... (In a duel she backs up to the other meanwhile, as near as it reaches.)
        p.variant = 'lashup';
        await stepUp(g, mite, dir, lies(me, dir) - 1, last ? 380 : 300, t => { me.rot = -dir * 0.06 * easeOut(t); });
        if (!k) await coming;
        // ...and down with a crack.
        p.variant = 'lashdown';
        me.rot = 0;
        pulse(me, 'sideSquash');
        const at = { x: me.x + dir * TIP * s, y: mite.y };
        fx.burst(at.x, at.y - s, s, [...DUST, ...mite.colors.slice(0, 1)], last ? 14 : 9, last ? 11 : 8, 30, 380);
        fx.star(at.x, at.y - 3 * s, 300);
        mite.hit = 1;
        await wait(last ? 160 : 200, g);
        if (last) killMite(mite);
        else mite.hit = 0;
      }
      await wait(300, g);
    } finally {
      if (p.variant === 'lashup' || p.variant === 'lashdown') p.variant = null;
      me.rot = 0;
    }
    setShape(me, 'normal', 'front');
    await wait(180, g);
  },
};
