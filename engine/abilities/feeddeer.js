// She feeds her hind: one of her golden-horned deer comes walking up to her (or steps out of a glint
// of moonlight, where there's no room to walk), and she turns to it and holds out a handful of
// berries. It lowers its head and eats from her hand, nuzzles her (a heart), and bounds off and
// fades away while she waves after it.
//
// The hind is deer.js's.

import { wait, animate, lerp, clamp } from '../core.js';
import { setShape } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { baseOf } from '../travel.js';
import { deerProp } from './deer.js';
import { glint, motes, moonOf } from './moonlight.js';

const NEAR = 14, FAR = 46;          // where it stands to eat, and where it comes from, her pixels to the side

export default {
  label: 'Feeds deer',
  size: 'big',
  async idle(g) {
    const me = g.me, s = me.s, p = me.pose, q = me.anchor ? baseOf(me.anchor).geom() : null;
    // The side with room for it, if either has.
    const room = side => (q ? (side > 0 ? q.x2 - me.x : me.x - q.x1) : 0) / s;
    const side = room(1) >= room(-1) ? 1 : -1;
    if (room(side) < NEAR + 6) return;
    const stand = me.x + side * NEAR * s, from = me.x + side * clamp(room(side) - 9, NEAR, FAR) * s;
    const deer = deerProp(me, { x: from, y: me.y, dir: -side, gait: 'walk' });
    deer.alpha = 0;
    try {
      // In it comes (out of a glint of moonlight if there's no room to walk).
      if (Math.abs(from - stand) < 6 * s) { glint(me, stand, me.y - 9 * s, { arm: 3, life: 520 }); motes(me, stand, me.y - 8 * s, moonOf(me), { n: 10, spread: 7 }); }
      await animate(clamp(Math.abs(from - stand) / (14 * s), 0.6, 2.4) * 1000, g, t => {
        deer.x = lerp(from, stand, t); deer.alpha = Math.min(1, t * 4);
        if (t > 0.4) p.eyes = side > 0 ? 'right' : 'left';
      });
      deer.gait = 'stand';
      // She turns to it and holds out a handful of berries; it eats from her hand.
      setShape(me, 'side', 'side', side);
      await wait(220, g);
      Object.assign(p, { holdArm: 'R', hold: 'berries', armR: 1.1 });
      await wait(420, g);
      deer.graze = true;
      await animate(1500, g, t => { deer.y = me.y + Math.round(Math.sin(t * Math.PI * 9)) * 0.4 * s; });
      deer.y = me.y;
      Object.assign(p, { hold: null, armR: 'side' });
      deer.graze = false;
      await wait(200, g);
      // It nuzzles her.
      p.eyes = 'closed';
      await animate(380, g, t => { deer.x = lerp(stand, stand - side * 2 * s, Math.sin(Math.PI * t)); });
      fx.heart(me.x + side * 5 * s, me.y - 15 * s, s);
      await wait(500, g);
      p.eyes = side > 0 ? 'right' : 'left';
      // And off it bounds, fading away, while she waves.
      deer.dir = side; deer.gait = 'gallop';
      const x0 = deer.x;
      p.armR = 'up';
      await animate(900, g, t => {
        deer.x = x0 + side * 40 * s * t; deer.alpha = 1 - Math.max(0, (t - 0.35) / 0.65);
        p.armR = Math.floor(t * 6) % 2 ? 'up' : 2.4;
      });
    } finally {
      props.delete(deer);
      Object.assign(p, { hold: null, armR: 'side', eyes: 'center' });
    }
    setShape(me, 'normal', 'front');
    await wait(200, g);
  },
};
