// Around the world (Yoyo's attack): it rolls into place, throws its finger loop up into the air over
// itself and swings from it, once all the way round on a short string, then again on a longer one,
// faster, and at the bottom of that second round it catches the pest and sends it flying. It winds
// its string in and lands with a spin.

import { clamp, lerp, animate, wait, easeInOut } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { miteTo } from '../acts.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { shove, onSurface } from './weapons.js';
import { knockFlying } from './knockback.js';
import { stringProp, unwind, throwLoop, windIn, spinBy, upright, rewound, hubOf } from './yoyostring.js';

const SHORT = 12, LONG = 21;     // the string's length in the first round and at the blow, its pixels
const BLOW = 0.42;               // where in the second round it hits (radians past the bottom)
const APART = 15;                // how far from the pest it starts, its pixels

export default {
  label: 'Around the world',
  async attack(g, mite) {
    const me = g.me, p = me.pose, s = me.s, dir = Math.sign(mite.x - me.x) || 1;
    let str = null, y0 = me.y;
    try {
      setShape(me, 'normal', 'front');
      p.eyes = dir > 0 ? 'right' : 'left';
      // Rolling into place, the pest just out of its reach. (In a duel the other stays where it is.)
      const at = onSurface(me, mite.x - dir * APART * s);
      if (Math.abs(at - me.x) > 2 * s) {
        let last = me.x;
        unwind(me);
        await shove(g, at, clamp(Math.abs(at - me.x) / (40 * s), 0.15, 0.6) * 1000, easeInOut, () => { spinBy(me, me.x - last); last = me.x; });
        await upright(g, dir, 120);
        p.eyes = dir > 0 ? 'right' : 'left';
      }
      await miteTo(g, mite, me.x + dir * APART * s, 500);
      // The loop up over it.
      y0 = me.y;
      const x0 = me.x, high = (LONG + 2) * s, hub0 = hubOf(me), top = { x: x0, y: hub0.y - high };
      pulse(me, 'squash');
      await wait(120, g);
      str = stringProp(me, () => top);
      str.reach = 0;
      unwind(me);
      me.moving = true;
      await throwLoop(g, str, 170);
      // Round it goes: a = 0 at the bottom, forward, up over the top and down behind.
      const place = (a, len) => { me.x = top.x + dir * Math.sin(a) * len * s; me.y = y0 + (top.y + Math.cos(a) * len * s - hub0.y); };
      await animate(170, g, t => { place(-0.35 * t, lerp(high / s, SHORT, easeInOut(t))); me.rot -= dir * 0.1; });
      const streak = () => { const h = hubOf(me); fx.emit({ kind: 'square', x: h.x, y: h.y, life: 210, size: 1.3, color: me.look.color('@main', 0, 0, 0), shrink: true, fade: 0.45 }); };
      await animate(430, g, t => { place(-0.35 + (0.35 + 2 * Math.PI) * t ** 1.3, SHORT); me.rot += dir * 0.45; streak(); });
      let hit = false, blow = null;
      const strike = () => {
        hit = true;
        blow = knockFlying(g, mite, dir, { far: 26, high: 16, ms: 720 });
        blow.catch(() => {});
      };
      await animate(400, g, t => {
        const a = (2 * Math.PI + BLOW) * t;
        place(a, lerp(SHORT, LONG, clamp((t - 0.35) / 0.5, 0, 1)));
        me.rot += dir * 0.6;
        streak();
        if (!hit && t >= 1) strike();
      });
      // On past it, up in front and back down.
      await animate(520, g, t => { place(BLOW + 0.9 * Math.sin(t * Math.PI * 0.5) - (BLOW + 0.9) * t * t, LONG); me.rot += dir * 0.4 * (1 - t * 0.6); });
      const x1 = me.x, y1 = me.y;
      await windIn(g, str, 160);
      props.delete(str);
      await animate(150, g, t => { me.x = lerp(x1, x0, t); me.y = lerp(y1, y0, t * t); });
      me.moving = false;
      await upright(g, dir);
      pulse(me, 'squash');
      await blow;
      await wait(160, g);
    } finally {
      if (str) props.delete(str);
      me.moving = false;
      p.eyes = 'center';
      rewound(me);
    }
  },
};
