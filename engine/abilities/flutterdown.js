// Drifting down like a feather (Cupid), his way down from high up: he holds his wings up high and
// still (his "glide" look), like a little parachute, and floats down swaying gently from side to
// side, now and then a little white feather drifting off; just over the spot he gives a few quick
// flaps and settles, facing you. It's how he comes down from anywhere, also when he's dropped; a
// little way down, along or up he just flutters (wingflight.js).

import { clockNow } from '../clock.js';
import { clamp, lerp, rand, tick, wait } from '../core.js';
import { spotPoint, spotScale, setShape, pulse } from '../companion.js';
import * as fx from '../particles.js';
import wingflight, { wingbeat } from './wingflight.js';

const SPEED = 22;               // how fast he sinks, his pixels per second
const SWAY = 5;                 // how far he sways to each side, his pixels
const FLAPS = 0.12;             // the last part of the way, his wings beat again to settle
const LOW = 14;                 // a drop smaller than this (his pixels) he just flutters down

// A little white feather off his wings at (x, y), rocking down and fading (his wings' colors).
function feather(me, x, y) {
  const s = me.s, c = k => me.look.color('@' + k, 0, 0, clockNow()), u = Math.max(1, Math.round(s * 0.6));
  fx.emit({ kind: 'sprite', art: [[0, 0, c('W')], [1, 1, c('W')], [1, 2, c('w')], [2, 3, c('v')]], x, y, vx: rand(-2, 2) * s, vy: rand(3, 5) * s,
    life: rand(1300, 1800), scale: u, wobble: true, fade: 1 });
}

export default {
  label: 'Floats down',
  size: 'medium',
  down: true,
  async travel(spot, g) {
    const me = g.me, p = me.pose;
    let end = spotPoint(me, spot);
    if (!end) return;
    if (end.y - me.y < LOW * me.s) return wingflight.travel(spot, g);
    const x0 = me.x, y0 = me.y, s = me.s, s1 = spotScale(me, spot), drop = end.y - y0;
    try {
      setShape(me, 'normal', 'front');
      p.variant = 'glide';
      p.eyes = 'down';
      const dur = clamp(drop / (SPEED * s), 0.3, 7) * 1000, sways = Math.max(1, Math.round(drop / (26 * s))), t0 = clockNow();
      let nextFeather = t0 + rand(500, 900);
      for (;;) {
        await tick(g);
        const now = clockNow(), t = Math.min(1, (now - t0) / dur);
        end = spotPoint(me, spot) || end;
        const sway = Math.sin(t * Math.PI * 2 * sways) * SWAY * s * (1 - t);
        me.x = lerp(x0, end.x, t) + sway;
        me.y = lerp(y0, end.y, t);
        me.rot = -Math.cos(t * Math.PI * 2 * sways) * 0.07 * (1 - t);
        me.s = Math.round(lerp(s, s1, t));
        // The last bit, a few quick flaps to settle.
        if (t > 1 - FLAPS && p.variant === 'glide') { p.variant = null; wingbeat(me); p.eyes = 'center'; }
        if (now > nextFeather && t < 0.8) { nextFeather = now + rand(900, 1500); feather(me, me.x + rand(-6, 6) * s, me.y - 9 * s); }
        if (t >= 1) break;
      }
      me.x = end.x; me.y = end.y; me.rot = 0;
      pulse(me, 'squash');
      await wait(160, g);
    } finally {
      me.rot = 0;
      p.variant = null;
      wingbeat(me, false);
      p.eyes = 'center';
    }
  },
};
