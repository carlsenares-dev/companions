// Twirling down like a sycamore seed, a little star's way down (Spark): it gives a little hop off
// into the air and spins round its middle as it sinks, slowly at first, faster, then slower again,
// drifting over to the spot as it goes, and as each point comes round to the top a sparkle flicks
// off it. It comes to rest upright, and after a long twirl it's a little dizzy (three stars circle
// its head) before it shakes it off. A small drop it just floats down. It's how it comes down from
// anywhere, also when it's dropped; going along or up it floats (starfloat.js).

import { animate, wait, clamp, lerp, easeOut, easeInOut } from '../core.js';
import { setShape, pulse, spotPoint, spotScale } from '../companion.js';
import * as fx from '../particles.js';
import { starlightOf } from './starlight.js';
import { RAINBOW, spunPoints, speck } from './twinkle.js';
import { floatTo } from './starfloat.js';
import { dizzy } from './ballroll.js';

const FALL = 20;                 // how fast it sinks, its pixels per second
const TURN = 1300;               // about how long a turn takes, ms (a whole number of turns, so it ends upright)
const SWAY = 3;                  // how far it swings out to the sides as it spins (its pixels)
const LOW = 12;                  // a drop smaller than this (its pixels) it just floats down

export default {
  label: 'Twirls down like a sycamore seed',
  down: true,
  async travel(spot, g) {
    const me = g.me, p = me.pose;
    let end = spotPoint(me, spot);
    if (!end) return;
    if (end.y - me.y < LOW * me.s) return floatTo(g, spot);
    const s0 = me.s, s1 = spotScale(me, spot), dir = Math.sign(end.x - me.x) || me.face || 1;
    setShape(me, 'normal', 'front');
    p.eyes = 'wide';
    // A little hop off into the air.
    const ya = me.y;
    await animate(260, g, t => { me.y = ya - 3 * s0 * Math.sin(Math.PI * t * 0.5); });
    const x0 = me.x, y0 = me.y, dur = clamp((end.y - y0) / (FALL * s0), 1, 6) * 1000;
    const turns = Math.max(1, Math.round(dur / TURN));
    p.eyes = 'closed';                                          // wheee
    me.rotAround = 'center';
    let quarter = 0;
    try {
      await animate(dur, g, t => {
        end = spotPoint(me, spot) || end;
        // Slowly at first, faster, and slower again as it nears the ground.
        const a = dir * turns * Math.PI * (1 - Math.cos(Math.PI * t)), fade = 1 - easeOut(t);
        me.rot = a;
        me.x = lerp(x0, end.x, easeInOut(t)) + Math.sin(a) * SWAY * s0 * fade;
        me.y = lerp(y0, end.y, easeOut(t) * 0.25 + t * 0.75);
        me.s = Math.round(lerp(s0, s1, clamp((t - 0.6) / 0.3, 0, 1)));
        // A sparkle flicks off each point as it comes round to the top.
        const q = Math.floor(Math.abs(a) / (Math.PI / 2));
        if (q !== quarter) {
          quarter = q;
          const [top] = spunPoints(me, 0);
          speck(me, top.x, top.y, { vx: dir * 9 * me.s, vy: -3 * me.s, star: 0.3 });
        }
      });
    } finally {
      me.rot = 0; me.rotAround = 'feet';
    }
    // Down it settles, upright, in a little ring of sparkles.
    pulse(me, 'squash');
    const s = me.s, light = starlightOf(me);
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2;
      fx.emit({ kind: 'square', x: me.x, y: me.y - s, vx: Math.cos(a) * 12 * s, vy: Math.sin(a) * 4 * s - 2 * s, life: 420, size: 0.55,
        color: k % 2 ? RAINBOW[(k >> 1) % RAINBOW.length] : light[1], shrink: true, fade: 0.9 });
    }
    if (turns > 1) {
      p.eyes = 'center';
      await dizzy(g, 900);
      // A shake, and it's itself again.
      me.rotAround = 'center';
      try { await animate(320, g, t => { me.rot = 0.14 * Math.sin(t * 4 * Math.PI) * (1 - t); }); } finally { me.rot = 0; me.rotAround = 'feet'; }
    } else {
      p.eyes = 'wide';
      await wait(260, g);
    }
    p.eyes = 'center';
  },
};
