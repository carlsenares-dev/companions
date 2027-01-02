// Fluttering about on little wings (Cupid), his way everywhere, near or far: side-on toward where
// he's going, his wings beating fast on his back, he flies upright in a gentle arc (higher on a long
// trip), bobbing with his wingbeats, a little heart floating off behind him now and then, and settles
// over the spot facing you again.
//
// takeWing, flyAt and the wingbeat are shared with his moves up in the air (hugmother.js,
// lovematch.js, arrowflight.js): off his spot into the air, from point to point there, and back
// down with this travel (travelTo(home, g, 'wingflight')).

import { clockNow } from '../clock.js';
import { clamp, lerp, easeInOut, tick, wait, animate } from '../core.js';
import { spotPoint, spotScale, setShape } from '../companion.js';
import { wayBack } from '../travel.js';
import { floatHeart } from './hearts.js';

const SPEED = 34;               // his pixels per second
const FAST = 2.4;               // how much faster his wings beat flying than hovering (the design's "cycle")

// His wings beating fast (`on`), or at their easy hovering pace again.
export function wingbeat(me, on = true) { me.pose.pace = on ? FAST : 1; }
// Bobbing with his wingbeats, now.
const bob = (me, now) => Math.round(Math.sin(now / 95) * 0.6 * me.s);

// Off his spot into the air, for something up there: the spot is where he comes back to (or lands, if
// he's interrupted). Returns it.
export function takeWing(me) {
  const home = me.anchor;
  Object.assign(me, { dest: wayBack(home), moving: true, anchor: null });
  wingbeat(me);
  return home;
}

// Flying from where he is to to() (a point in the air, read every frame: where his feet would be)
// over ms, side-on the way he goes, in an arc `lift` of his pixels high.
export async function flyAt(g, to, ms, { lift = 3 } = {}) {
  const me = g.me, x0 = me.x, y0 = me.y;
  wingbeat(me);
  await animate(ms, g, t => {
    const q = to(), k = easeInOut(t), dir = Math.sign(q.x - x0);
    if (dir && dir !== me.face && Math.abs(q.x - me.x) > 2 * me.s) setShape(me, 'side', 'side', dir);
    me.x = lerp(x0, q.x, k);
    me.y = lerp(y0, q.y, k) - Math.sin(Math.PI * t) * lift * me.s;
    me.bob = bob(me, clockNow());
  });
  me.bob = 0;
}

export default {
  label: 'Little wings',
  size: 'medium',
  async travel(spot, g) {
    const me = g.me, p = me.pose;
    let end = spotPoint(me, spot);
    if (!end) return;
    const x0 = me.x, y0 = me.y, s = me.s, s1 = spotScale(me, spot), dist = Math.hypot(end.x - x0, end.y - y0);
    if (dist < 0.5) return;
    let dir = Math.sign(end.x - x0) || me.face || 1;
    try {
      setShape(me, 'side', 'side', dir);
      p.eyes = dir > 0 ? 'right' : 'left';
      wingbeat(me);
      await wait(110, g);
      const dur = clamp(dist / (SPEED * s), 0.35, 6) * (me.hurry ? 500 : 1000);
      const peak = Math.min(y0, end.y) - clamp(dist * 0.08, 1 * s, 14 * s);
      const t0 = clockNow();
      let nextHeart = t0 + 500;
      for (;;) {
        await tick(g);
        const now = clockNow(), t = Math.min(1, (now - t0) / dur), k = easeInOut(t);
        end = spotPoint(me, spot) || end;
        // Up over the peak and down onto the spot (a curve bent through it).
        const x = lerp(x0, end.x, k), c = 2 * peak - (y0 + end.y) / 2;
        if (Math.abs(x - me.x) > 0.3 && Math.sign(x - me.x) !== dir) { dir = -dir; setShape(me, 'side', 'side', dir); p.eyes = dir > 0 ? 'right' : 'left'; }
        me.x = x; me.y = (1 - k) * (1 - k) * y0 + 2 * (1 - k) * k * c + k * k * end.y;
        me.s = Math.round(lerp(s, s1, k));               // (bigger or smaller there: a line of text)
        me.bob = t < 1 ? bob(me, now) : 0;
        if (now > nextHeart && t < 0.85) {
          nextHeart = now + 700 + 600 * Math.random();
          floatHeart(me, me.x - dir * 5 * s, me.y - 9 * s, { size: 0, vx: -dir * 3, vy: -3, life: 900 });
        }
        if (t >= 1) break;
      }
      me.x = end.x; me.y = end.y;
    } finally {
      me.bob = 0;
      wingbeat(me, false);
      p.eyes = 'center';
    }
    setShape(me, 'normal', 'front');
    await wait(120, g);
  },
};
