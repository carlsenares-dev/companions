// Napping on a little cloud under the stars (Cupid, the Unicorn): a soft cloud puffs up under it and
// it settles onto it, a little above its spot, and dozes off: curled up in its "curl" look when its
// design has one (lying side-on when the look is its side view's, legs tucked in), else as it is,
// its wings folded in its "tuck" look if it has one. The cloud rises and sinks a little as it
// breathes, and a few little stars come out over it one by one and twinkle. Waking, the stars go
// out, it hops off, and the cloud melts away.

import { clockNow } from '../clock.js';
import { env, wait, animate, rand, pick, clamp, easeOut } from '../core.js';
import { setShape, pulse, aboveHead } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { cloud } from './lightning.js';

const CLOUD = ['#FFFFFF', '#F6EEF8', '#DED0EA', '#C2B1D8'];   // a soft cloud with a blush of lilac
const STARS = ['#FFFFFF', '#FFF6C8', '#FFE58A'];
const HIGH = 3;                 // how high over its spot it lies on the cloud, its pixels
const naps = new WeakMap();

// Its sleeping look: [shape, view, variant] (see the top).
function curledUp(me) {
  const body = me.design.body;
  if (body.side?.variants?.curl) return ['sideLie', 'side', 'curl'];
  if (body.variants?.curl) return ['normal', 'front', 'curl'];
  return ['normal', 'front', body.variants?.tuck ? 'tuck' : null];
}

// Little stars over it (each [dx, dy] of its pixels from just above its head, when it comes out),
// twinkling, drawn in front of everyone. shown (0..1): how many have come out.
function starsProp(me, at) {
  const stars = [[-9, -3], [7, -6], [1, -10], [-4, -14], [11, 1]].map(([dx, dy], i) => ({ dx, dy, phase: rand(0, 6), at: i / 5 }));
  const prop = { kind: 'napStars', owner: me, alpha: 1, shown: 0 };
  prop.drawFront = now => {
    const ctx = env.ctx, s = me.s, q = at();
    for (const st of stars) {
      if (st.at >= prop.shown) continue;
      const tw = Math.sin(now / 420 + st.phase), x = Math.round(q.x + st.dx * s), y = Math.round(q.y + st.dy * s);
      ctx.fillStyle = tw > 0.3 ? STARS[0] : STARS[1];
      ctx.fillRect(x, y, s, s);
      if (tw > -0.2) {                                   // its rays, while it twinkles bright
        ctx.fillStyle = STARS[2];
        for (const [c, r] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) ctx.fillRect(x + c * s, y + r * s, s, s);
      }
    }
  };
  props.add(prop);
  return prop;
}

export default {
  label: 'Naps on a little cloud under the stars',
  sleep: {
    zeds: me => aboveHead(me),
    async fallAsleep(g) {
      const me = g.me, s = me.s, p = me.pose, base = { x: me.x, y: me.y }, [shape, view, look] = curledUp(me);
      me.rot = 0;
      setShape(me, 'normal', 'front');
      await wait(150, g);
      // The cloud puffs up under it.
      const seat = cloud(me, { x: base.x, y: base.y + s, w: me.shapes.normal.bw + 10, h: 7, colors: CLOUD, grow: 0, front: false });
      const nap = { seat, stars: null, base, t0: 0 };
      naps.set(me, nap);
      await animate(500, g, t => {
        seat.grow = easeOut(t);
        if (Math.random() < 0.5) fx.emit({ kind: 'square', x: base.x + rand(-8, 8) * s, y: base.y - rand(0, 3) * s, vx: rand(-3, 3) * s, vy: -rand(3, 6) * s,
          life: 420, size: rand(0.9, 1.4), color: pick(CLOUD), shrink: true, fade: 0.7 });
      });
      // Up onto it, and curled up.
      await animate(260, g, t => { me.jump = HIGH * s * easeOut(t); });
      setShape(me, shape, view, view === 'side' ? (Math.random() < 0.5 ? 1 : -1) : me.face);
      Object.assign(p, { variant: look, eyes: 'closed', ...(look === 'curl' ? { legs: 'none', armL: 'none', armR: 'none' } : {}) });
      pulse(me, view === 'side' ? 'sideLie' : 'squash');
      await wait(400, g);
      // The stars come out over it.
      nap.stars = starsProp(me, () => aboveHead(me) || { x: me.x, y: me.y - 16 * s });
      nap.t0 = clockNow();
    },
    // The cloud and it rise and sink a little as it breathes; the stars come out one by one.
    sleeping(me, now) {
      const nap = naps.get(me);
      if (!nap) return;
      const breath = Math.sin(now / 1100) * 0.5 + 0.5, s = me.s;
      me.jump = (HIGH + breath) * s;
      nap.seat.y = nap.base.y + s - Math.round(breath * s);
      if (nap.stars) nap.stars.shown = clamp((now - nap.t0) / 4000, 0, 1);
    },
    async wakeUp(g) {
      const me = g.me, s = me.s, p = me.pose, nap = naps.get(me);
      naps.delete(me);
      if (!nap) return;
      try {
        if (nap.stars) await animate(260, g, t => { nap.stars.alpha = 1 - t; });
        Object.assign(p, { variant: null, legs: 'stand', armL: 'side', armR: 'side' });
        setShape(me, 'normal', 'front');
        // A hop off, and the cloud melts away.
        const h0 = me.jump;
        await animate(320, g, t => { me.jump = h0 * (1 - t) + 4 * 4 * s * t * (1 - t); nap.seat.grow = 1 - 0.6 * t; });
        me.jump = 0;
        pulse(me, 'squash');
        fx.burst(nap.base.x, nap.base.y - 2 * s, s, CLOUD, 10, 8, -6, 500);
        await animate(260, g, t => { nap.seat.grow = 0.4 * (1 - t); nap.seat.alpha = 1 - t; });
      } finally {
        props.delete(nap.seat);
        if (nap.stars) props.delete(nap.stars);
        me.jump = 0;
      }
    },
  },
};
