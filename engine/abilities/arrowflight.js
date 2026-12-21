// Following his own arrow (Cupid), a way to get somewhere far: he looses a love arrow high over to
// where he's going, and it leaves a ribbon of little hearts hanging in the air along its arc before
// it sticks in the ground there, quivering. Then he flutters after it along the hearts, which pop as
// he passes them, plucks the arrow out with a twinkle and settles, facing you. (In a duel there's
// no time for that: he just flies.)

import { clockNow } from '../clock.js';
import { clamp, lerp, tick, wait } from '../core.js';
import { spotPoint, spotScale, tripLength, setShape } from '../companion.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';
import { arcAt, lower, putAway } from './archery.js';
import { loveOf, heartPx, heartColors } from './hearts.js';
import { shootLove } from './lovearrow.js';
import wingflight, { wingbeat } from './wingflight.js';

const NEAR = 40;                // nearer than this (his pixels) he just flies over
const SPEED = 40;               // his pixels per second along the arc (a little quicker than fluttering about)
const GAP = 7;                  // a heart every this many of his pixels along the arrow's way

// The hearts the arrow leaves hanging in the air: one every GAP pixels of its way, each popping
// (a little burst) when pop(x, dir) says he's gone past it.
function heartTrail(me) {
  const s = me.s, beats = [];
  const prop = { kind: 'heartTrail', owner: me, alpha: 1 };
  prop.add = (x, y) => { const last = beats[beats.length - 1]; if (!last || Math.hypot(x - last.x, y - last.y) >= GAP * s) beats.push({ x, y, t0: clockNow() }); };
  prop.pop = (x, dir) => {
    for (let i = beats.length - 1; i >= 0; i--) {
      if ((beats[i].x - x) * dir > 0) continue;
      fx.burst(beats[i].x, beats[i].y, s, loveOf(me).slice(0, 3), 4, 5, 0, 260);
      beats.splice(i, 1);
    }
  };
  prop.drawFront = now => {
    const px = heartPx(0, heartColors(me)), k = Math.max(1, Math.round(s * 0.7));
    for (const b of beats) blit(px, b.x, b.y + Math.round(Math.sin((now - b.t0) / 260) * 0.6 * s), k, now, null);
  };
  props.add(prop);
  return prop;
}

export default {
  label: 'Follows his arrow along a trail of hearts',
  goes: (me, spot) => tripLength(me, spot) >= NEAR,
  async travel(spot, g) {
    const me = g.me, p = me.pose, s = me.s;
    let end = spotPoint(me, spot);
    if (!end) return;
    const dist = Math.hypot(end.x - me.x, end.y - me.y);
    if (g.duel || dist < NEAR * s) return wingflight.travel(spot, g);
    const goal = () => spotPoint(me, spot) || end, dir = Math.sign(end.x - me.x) || 1;
    const lift = clamp(dist / s * 0.3, 10, 40);
    let arrow = null, trail = null;
    try {
      // He looses his arrow high over there; it leaves hearts hanging along its way.
      trail = heartTrail(me);
      arrow = await shootLove(g, goal, { lift, speed: 300, aim: 240, fn: (a, t) => { if (t > 0.08 && t < 0.92) trail.add(a.x, a.y); } });
      // It sticks in the ground there, quivering.
      arrow.landed = true;
      const a0 = Math.sign(arrow.angle || dir) * Math.max(Math.abs(arrow.angle), 2.5), t1 = clockNow();
      arrow.angle = a0;
      fx.burst(arrow.x, goal().y, s, ['#E9E2D8', '#CFC6B8'], 5, 6, 20, 280);
      const draw = arrow.drawFront;
      arrow.drawFront = now => { arrow.angle = a0 + Math.sin((now - t1) / 16) * 0.08 * Math.max(0, 1 - (now - t1) / 500); draw(now); };
      await lower(g);
      // After it he flies, along the hearts.
      setShape(me, 'side', 'side', dir);
      p.eyes = dir > 0 ? 'right' : 'left';
      wingbeat(me);
      await wait(120, g);
      const from = { x: me.x, y: me.y }, s1 = spotScale(me, spot), dur = clamp(dist / (SPEED * s), 0.8, 6) * 1000, t0 = clockNow();
      for (;;) {
        await tick(g);
        const now = clockNow(), t = Math.min(1, (now - t0) / dur), q = arcAt(from, goal(), lift * s, t);
        me.x = q.x; me.y = q.y;
        me.s = Math.round(lerp(s, s1, t));
        me.bob = t < 1 ? Math.round(Math.sin(now / 95) * 0.6 * s) : 0;
        trail.pop(me.x, dir);
        if (t >= 1) break;
      }
      // He plucks his arrow out, with a twinkle.
      const at = goal();
      me.x = at.x; me.y = at.y;
      props.delete(arrow); arrow = null;
      fx.star(me.x + dir * 2 * s, me.y - 3 * s, 420);
    } finally {
      for (const o of [arrow, trail]) if (o) props.delete(o);
      putAway(me);
      wingbeat(me, false);
      me.bob = 0;
      p.eyes = 'center';
    }
    setShape(me, 'normal', 'front');
    await wait(140, g);
  },
};
