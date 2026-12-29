// Trying to fly, the way a baby dragon does with wings far too small for it: side-on to where it's
// going, it crouches and flaps as hard as it can, dust flying, and slowly lifts off, its legs
// paddling. Then it flutters along, low and a little wobbly, sinking now and then and flapping even
// harder to catch itself, and comes down where it was going with a bump, worn out: it pants a
// moment, tongue out, sighs a puff of smoke and shakes it off. Up, down or across.
//
// Its wingbeat is the bat's, only quicker (flap in batflight.js: the side looks "flyup", "fly" and
// "flydown", the wings drawn behind it); it lands like the phoenix (touchDown in firewings.js), in
// a ring of dust instead of sparks.

import { clockNow } from '../clock.js';
import { clamp, lerp, rand, pick, easeInOut, tick, wait, animate } from '../core.js';
import { spotPoint, spotScale, setShape, pulse } from '../companion.js';
import * as fx from '../particles.js';
import { flap, flapBob } from './batflight.js';
import { touchDown } from './firewings.js';
import { noseOf, wisp } from './smokering.js';

const BEAT = 42;                  // ms per look of a wingbeat: as fast as its little wings go
const HARD = 30;                  // ... flapping harder still, to catch itself
const SPEED = 17;                 // its pixels per second (the phoenix flies at 34)
const LIFT = 4;                   // how far it struggles up off the ground before it's away, its pixels
const DUST = ['#E9E2D8', '#D8CFC2', '#FFFFFF'];
const SWEAT = '#9FD3F5';

// Its wings and legs in the air, now: a quick wingbeat (quicker still when it's struggling), its
// legs paddling, and lifted a little on each downstroke.
function flutter(me, now, beat = BEAT) {
  flap(me, now, beat);
  me.bob = flapBob(me, now, beat);
  me.pose.stride = now / 70;
}

export default {
  label: 'Tries to fly',
  size: 'medium',
  async travel(spot, g) {
    const me = g.me, p = me.pose;
    let end = spotPoint(me, spot);
    if (!end) return;
    let dir = Math.sign(end.x - me.x) || me.face || 1;
    try {
      // A crouch, and it flaps as hard as it can, dust flying, until it lifts off, a little at a time.
      setShape(me, 'side', 'side', dir);
      await wait(180, g);
      pulse(me, 'sideSquash');
      await wait(160, g);
      p.legs = 'walk';
      const s = me.s, ya = me.y;
      await animate(me.hurry ? 450 : 900, g, t => {
        const now = clockNow();
        flutter(me, now, HARD);
        me.y = ya - LIFT * s * t * t - (t > 0.5 ? Math.sin(t * 25) * 0.4 * s : 0);
        if (Math.random() < 0.35 * (1 - t)) fx.emit({ kind: 'square', x: me.x + rand(-5, 5) * s, y: ya, vx: rand(-14, 14) * s, vy: -rand(2, 6) * s,
          life: rand(260, 420), size: rand(0.5, 0.8), color: pick(DUST), shrink: true, fade: 0.9 });
      });
      // Away it flutters, low and wobbly, in an arc over to the spot.
      const x0 = me.x, y0 = me.y, s1 = spotScale(me, spot), dist = Math.hypot(end.x - x0, end.y - y0);
      const dur = clamp(dist / (SPEED * s), 1, 7) * (me.hurry ? 500 : 1000);
      // A low arc (going down it barely rises first: it can't get much higher than it is).
      const hump = end.y > y0 + 12 * s ? 2 * s : clamp(dist * 0.12, 3 * s, 10 * s), high = (me.shape.bh + me.shape.leg + 2) * s;
      const t0 = clockNow();
      let nextSweat = 0;
      for (;;) {
        await tick(g);
        const now = clockNow(), t = Math.min(1, (now - t0) / dur), k = easeInOut(t);
        end = spotPoint(me, spot) || end;
        const x = lerp(x0, end.x, k);
        // Now and then it sinks a little and flaps harder to catch itself. (Never off the top of the screen.)
        const sag = Math.max(0, Math.sin(t * Math.PI * 5 + 1)) * Math.sin(Math.PI * t);
        const y = Math.max(high, lerp(y0, end.y, k) - hump * Math.sin(Math.PI * t) + sag * 2.2 * s);
        if (Math.abs(x - me.x) > 0.3 && Math.sign(x - me.x) !== dir) { dir = -dir; setShape(me, 'side', 'side', dir); }
        me.x = x; me.y = y;
        me.s = Math.round(lerp(s, s1, k));               // (bigger or smaller there: a line of text)
        flutter(me, now, sag > 0.4 ? HARD : BEAT);
        if (sag > 0.6 && now > nextSweat) {               // a drop of sweat flies off
          nextSweat = now + 500;
          fx.emit({ kind: 'square', x: me.x - dir * 2 * s, y: me.y - (me.shape.bh + me.shape.leg) * s, vx: -dir * rand(4, 8) * s, vy: -rand(6, 10) * s, g: 50 * s,
            life: 420, size: 0.5, color: SWEAT, fade: 1 });
        }
        if (t >= 1) break;
      }
      me.x = end.x; me.y = end.y;
      Object.assign(p, { stride: 0 });
      await touchDown(g, DUST);
      // Worn out: it pants, tongue out, and sighs a puff of smoke.
      for (let k = 0; k < 3; k++) {
        p.variant = 'pant'; pulse(me, 'stretch'); await wait(170, g);
        p.variant = null; await wait(140, g);
      }
      wisp(me, noseOf(me), 4);
      p.eyes = 'closed';
      await wait(380, g);
      p.eyes = 'center';
    } finally {
      Object.assign(p, { variant: null, legs: 'stand', stride: 0 });
      me.bob = 0;
    }
  },
};
