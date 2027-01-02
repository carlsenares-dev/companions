// Running like a deer: she turns side-on and sets off in a light, silent run of low bounding leaps
// along her surface, her bow on her back, and then takes one long flying leap the rest of the way,
// faint motes of moonlight trailing behind her. She lands softly, a few leaves stirring, and
// straightens up.
//
// The light is her outfit's (moonlight.js).

import { wait, animate, lerp, clamp, easeOut } from '../core.js';
import { setShape, pulse, spotPoint, spotScale } from '../companion.js';
import { baseOf } from '../travel.js';
import { shove } from './weapons.js';
import { hang } from './warleap.js';
import { moonOf, motes } from './moonlight.js';
import { leaves } from './leapshot.js';

const STEP = 15, LOW = 5;       // a bound of the run-up: how far and how high, her pixels

export default {
  label: 'Deer run',
  size: 'medium',
  // (It leaps out of the way of a big attack, or comes down: getaway.js.)
  leaves(me, x, y, lands) { leaves(me, x, y - me.s, lands ? 5 : 12); motes(me, x, y - 5 * me.s, moonOf(me), { n: lands ? 4 : 9, spread: 5 }); },
  async travel(spot, g) {
    const me = g.me, p = me.pose;
    let end = spotPoint(me, spot);
    if (!end) return;
    const s0 = me.s, s1 = spotScale(me, spot), dir = Math.sign(end.x - me.x) || 1, light = moonOf(me);
    setShape(me, 'side', 'side', dir);
    await wait(200, g);
    me.rotAround = 'center';
    try {
      // The run-up: low bounds along her surface toward the spot, while there's room.
      p.legs = 'walk';
      const base = me.anchor ? baseOf(me.anchor) : null;
      for (let k = 0; k < 3; k++) {
        const q = base?.geom();
        end = spotPoint(me, spot) || end;
        const left = Math.abs(end.x - me.x), room = q ? (dir > 0 ? q.x2 - me.x : me.x - q.x1) - 8 * s0 : 0;
        if (!q || room < STEP * s0 || left < 2.2 * STEP * s0) break;
        const x0 = me.x, h = LOW * s0;
        await shove(g, x0 + dir * STEP * s0, 330, t => t, t => {
          me.jump = 4 * h * t * (1 - t); p.stride = 1.2 + 2 * Math.sin(Math.PI * t); me.rot = dir * 0.08;
          if (Math.random() < 0.3) motes(me, me.x - dir * 3 * s0, me.y - me.jump - 4 * s0, light, { n: 1, spread: 1, rise: 2, life: 400 });
        });
        me.jump = 0;
        pulse(me, 'sideSquash');
        await wait(40, g);
      }
      // The long leap, the rest of the way.
      end = spotPoint(me, spot) || end;
      const x0 = me.x, y0 = me.y, dist = Math.hypot(end.x - x0, end.y - y0);
      const high = Math.max(0, y0 - end.y) * 0.3 + clamp(dist * 0.15, 6 * s0, 22 * s0);
      pulse(me, 'stretch');
      leaves(me, me.x, me.y, 3);
      me.moving = true;
      await animate(clamp(dist / (70 * s0), 0.6, 1.5) * 1000, g, t => {
        end = spotPoint(me, spot) || end;
        const u = hang(t);
        me.x = lerp(x0, end.x, u);
        me.y = lerp(y0, end.y, u) - 4 * high * u * (1 - u);
        me.s = Math.round(lerp(s0, s1, clamp((t - 0.4) / 0.4, 0, 1)));
        me.rot = dir * lerp(-0.1, 0.16, u);                         // rising, then leaning into the landing
        p.stride = 1.4;
        if (Math.random() < 0.5) motes(me, me.x - dir * 3 * me.s, me.y - 5 * me.s, light, { n: 1, spread: 2, rise: 2, life: 500 });
      });
      end = spotPoint(me, spot) || end;
      me.x = end.x; me.y = end.y; me.s = s1;
    } finally {
      me.rot = 0; me.rotAround = 'feet'; me.jump = 0;
      Object.assign(p, { legs: 'stand', stride: 0 });
    }
    // Down softly, and up she straightens.
    me.target = { ...me.shapes.sideSquash, view: 'side', face: dir };
    me.shape = { ...me.shapes.sideSquash };
    leaves(me, me.x, me.y, 5);
    await animate(260, g, t => { me.bob = Math.round((1 - easeOut(t)) * me.s); });
    me.bob = 0;
    setShape(me, 'side', 'side', dir);
    await wait(180, g);
    setShape(me, 'normal', 'front');
    await wait(120, g);
  },
};
