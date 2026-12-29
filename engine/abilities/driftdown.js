// Floating down like a dropped sheet (Mallow): it holds its arms up and drifts down slowly, its hem
// rippling, swaying from side to side like a falling leaf and tilting with each sway (hanging from
// its top), right through any window in its way (see-through inside it), and settles softly. It's
// how it comes down from anywhere, also when it's let go up in the air. Going along or up, it
// wafts instead (waft.js).

import { animate, clamp, lerp, easeOut } from '../core.js';
import { setShape, pulse, spotPoint, spotScale } from '../companion.js';
import * as fx from '../particles.js';
import { waftTo, fadeIn, wisp } from './waft.js';

const FALL = 18;                 // how fast it sinks, its pixels per second
const SWAY = 5;                  // how far it sways to each side (its pixels)
const TILT = 0.14;               // how far it tilts with a sway (radians)
const LOW = 12;                  // a drop smaller than this (its pixels) isn't worth drifting down

export default {
  label: 'Floats down',
  size: 'medium',
  down: true,
  async travel(spot, g) {
    const me = g.me, p = me.pose;
    let end = spotPoint(me, spot);
    if (!end) return;
    if (end.y - me.y < LOW * me.s) return waftTo(g, spot);
    const s0 = me.s, s1 = spotScale(me, spot), x0 = me.x, y0 = me.y;
    const dur = clamp((end.y - y0) / (FALL * s0), 0.9, 7) * 1000, sways = Math.max(1, Math.round(dur / 1500));
    setShape(me, 'normal', 'front');
    Object.assign(p, { armL: 'up', armR: 'up', eyes: 'down', pace: 2 });   // (its hem ripples faster)
    me.rotAround = 'top';                                       // it hangs from its top, like a sheet
    let side = 1;
    try {
      await animate(dur, g, t => {
        end = spotPoint(me, spot) || end;
        const fade = 1 - easeOut(t), a = 2 * Math.PI * sways * t;
        me.x = lerp(x0, end.x, t) + Math.sin(a) * SWAY * s0 * fade;
        me.y = lerp(y0, end.y, easeOut(t) * 0.25 + t * 0.75);   // sinking a little slower at the end
        me.rot = Math.cos(a) * TILT * fade;
        me.s = Math.round(lerp(s0, s1, clamp((t - 0.6) / 0.3, 0, 1)));
        fadeIn(me);
        // A wisp off the high side at the top of each sway.
        const now = Math.sign(Math.cos(a)) || side;
        if (now !== side) { side = now; wisp(me, -side); }
      });
    } finally {
      me.rot = 0; me.rotAround = 'feet'; me.alpha = 1;
      p.pace = 1;
    }
    // Down it settles, softly.
    pulse(me, 'squash');
    fx.star(me.x + 5 * me.s, me.y - 10 * me.s, 380);
    Object.assign(p, { armL: 'side', armR: 'side', eyes: 'center' });
  },
};
