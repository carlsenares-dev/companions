// Hopping, a snail's way: across a gap or up onto something, it tucks into its shell
// (snailshell.js) and the shell hops over in a little arc, turning over once, lands with a bump and
// a wobble, and it slides back out. A hop on the spot (a happy one) is just a squishy little
// bounce. "hop": "shellhop" makes every small jump one of these.

import { wait, animate, lerp, clamp } from '../core.js';
import { setShape, pulse } from '../companion.js';
import * as fx from '../particles.js';
import { tuckIn, comeOut } from './snailshell.js';

const DUST = ['#E9E2D8', '#D8CFC2'];

export default {
  label: 'Hops in its shell',
  async hop(target, g, toScale = g.me.s) {
    const me = g.me;
    let end = target();
    if (!end) return false;
    const s0 = me.s, x0 = me.x, y0 = me.y, dist = Math.hypot(end.x - x0, end.y - y0);
    // On the spot: a squishy bounce.
    if (dist < 2 * s0) {
      pulse(me, 'squash');
      await wait(90, g);
      setShape(me, 'stretch');
      await animate(280, g, t => { me.jump = 4 * 2.2 * s0 * t * (1 - t); });
      me.jump = 0;
      setShape(me, 'normal');
      pulse(me, 'squash');
      await wait(80, g);
      return true;
    }
    const dir = Math.sign(end.x - x0) || me.face || 1;
    await tuckIn(g, dir);
    const height = clamp(dist * 0.3, 3 * s0, 14 * s0) + Math.max(0, y0 - end.y) * 0.3, dur = clamp(dist * 1.6, 380, 800);
    me.rotAround = 'center';
    try {
      await animate(dur, g, t => {
        end = target() || end;
        me.x = lerp(x0, end.x, t); me.y = lerp(y0, end.y, t);
        me.jump = 4 * height * t * (1 - t);
        me.rot = dir * 2 * Math.PI * t;                  // turning over once on the way
        me.s = Math.round(lerp(s0, toScale, clamp((t - 0.35) / 0.3, 0, 1)));
      });
    } finally { me.rot = 0; me.rotAround = 'feet'; me.jump = 0; }
    // A bump, a wobble, and out it comes.
    fx.burst(me.x, me.y, me.s, DUST, 5, 5, 0, 260);
    me.rotAround = 'feet';
    await animate(260, g, t => { me.rot = 0.12 * Math.sin(t * 3 * Math.PI) * (1 - t); });
    me.rot = 0;
    await comeOut(g, { peek: 260 });
    return true;
  },
};
