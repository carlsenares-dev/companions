// Drifting there on a lazy river, the calmest way to get anywhere: its swim ring pops up round it,
// warm water wells up underneath and runs out in a long, gentle arc to where it's going (waterway.js),
// and off it drifts, sitting in its ring with its eyes shut, rocking slowly as the current carries
// it, a little steam rising. At the end the water splashes down and sinks away and sets it down,
// and the ring goes with a puff.

import { clockNow } from '../clock.js';
import { env, wait, animate, clamp, rand, easeOut } from '../core.js';
import { setShape, spotPoint } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { ride } from './waterway.js';
import { LOOKS } from './pond.js';

const SPEED = 16;                     // its pixels per second (walking is 12, but this is the long way round)
const RING = { pink: '#F47FA4', pinkShade: '#D45F87', white: '#FFF6F8', whiteShade: '#E6D3DA' };

// Its swim ring, a striped ring round its middle: the far half behind it, the near half in front.
// size: how blown up it is (0..1).
export function ringProp(me) {
  const o = { kind: 'ring', owner: me, size: 0, alpha: 1 };
  const draw = front => now => {
    if (o.size <= 0.05 || me.alpha <= 0) return;
    const s = me.s, A = (me.shape.bw / 2 + 3) * o.size, B = 3.4 * o.size, a = A - 3.6, b = B - 2;
    const X = Math.round(me.x - s / 2), Y = Math.round(me.y - me.jump + me.bob - (me.shape.leg + (o.turn == null ? 3 : 4)) * s - s / 2), ctx = env.ctx;
    for (let r = -Math.ceil(B); r <= Math.ceil(B); r++) {
      if ((r >= 0) !== front) continue;
      for (let c = -Math.ceil(A); c <= Math.ceil(A); c++) {
        if (Math.hypot(c / A, r / B) > 1 || Math.hypot(c / a, r / Math.max(0.6, b)) < 1) continue;
        const stripe = Math.floor((Math.atan2(r / B, c / A) + Math.PI + (o.turn ?? 0)) / (Math.PI / 4)) % 2, low = r >= Math.ceil(B) - 1;
        const shade = o.turn == null ? RING.whiteShade : '#BA849E';
        ctx.fillStyle = stripe ? (low ? shade : RING.white) : (low ? RING.pinkShade : RING.pink);
        ctx.fillRect(X + c * s, Y + r * s, s, s);
      }
    }
  };
  o.draw = draw(false); o.drawFront = draw(true);
  props.add(o);
  return o;
}

export default {
  label: 'Lazy river',
  size: 'big',
  async travel(spot, g) {
    const me = g.me, p = me.pose, s = me.s;
    const end = spotPoint(me, spot);
    if (!end) return;
    setShape(me, 'normal', 'front');
    const water = LOOKS.spring.water;
    let ring = null;
    try {
      // The ring pops up round it, and it settles into it.
      ring = ringProp(me);
      fx.puff(me.x, me.y - 3 * s, s, RING.white);
      await animate(260, g, t => { ring.size = easeOut(t); });
      Object.assign(p, { legs: 'none', variant: 'bliss' });
      await wait(250, g);
      // Off it drifts.
      const ms = clamp(Math.hypot(end.x - me.x, end.y - me.y) / (SPEED * s), 2.2, 6) * 1000;
      let nextWisp = 0;
      await ride(g, spot, water, { ms, w: 5, on: (q, t, dir) => {
        const now = clockNow();
        me.x = q.x; me.y = q.y + me.shape.leg * s;
        me.rotAround = 'feet'; me.rot = 0.05 * Math.sin(now / 520);
        if (now > nextWisp) {
          nextWisp = now + rand(200, 400);
          fx.emit({ kind: 'square', x: me.x + rand(-6, 6) * s, y: me.y - 2 * s, vx: -dir * rand(1, 3) * s, vy: -rand(4, 8) * s, life: rand(800, 1200), size: rand(0.5, 0.8), color: '#FFFFFF', fade: 0.4, wobble: true, shrink: true });
        }
      } });
      me.rot = 0;
      // Set down where it was going: out of the ring, which goes with a puff.
      const pt = spotPoint(me, spot);
      if (pt) { me.x = pt.x; me.y = pt.y; }
      Object.assign(p, { legs: 'stand', variant: null });
      await animate(200, g, t => { ring.size = 1 - t; });
      fx.puff(me.x, me.y - 2 * s, s, RING.pink);
      props.delete(ring); ring = null;
      await animate(240, g, t => { me.jump = Math.sin(Math.PI * t) * 2 * s; });
      me.jump = 0;
    } finally {
      if (ring) props.delete(ring);
      me.rot = 0;
    }
  },
};
