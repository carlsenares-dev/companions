// Vanishing in foxfire, the Kitsune's way to get somewhere far: little pale flames light round it
// one by one and circle it, faster and faster, and it fades away among them. Then they float off in
// a line, bobbing one behind the other, like the lights of a fox's wedding procession winding over
// the fields at night (kitsune no yomeiri). Where they stop they circle again, it's there in their
// middle with a little bounce, and they go out one by one. Foxfire in kitsunebi.js.

import { wait, animate, lerp, clamp, easeInOut } from '../core.js';
import { setShape, pulse, spotPoint, spotScale } from '../companion.js';
import { props } from '../stage.js';
import { foxfireProp, light, douse, flare } from './kitsunebi.js';

const N = 5;                     // foxfires
const GAP = 140;                 // ms between one foxfire and the next in the procession

// The flames in a ring round (c.x, c.y), turned `a`, flattened like a ring seen from the side.
function ring(prop, c, a, r, s) {
  prop.flames.forEach((f, i) => {
    const t = a + (i * Math.PI * 2) / prop.flames.length;
    f.x = c.x + Math.cos(t) * r * s; f.y = c.y + Math.sin(t) * r * 0.35 * s;
  });
}

export default {
  label: 'Disappears',
  size: 'big',
  async travel(spot, g) {
    const me = g.me, p = me.pose;
    const end = spotPoint(me, spot);
    if (!end) return;
    setShape(me, 'normal', 'front');
    const prop = foxfireProp(me);
    const mid = () => ({ x: me.x, y: me.y - 6 * me.s });
    try {
      // The foxfires light round it, one by one.
      for (let i = 0; i < N; i++) {
        const t = (i * Math.PI * 2) / N, c = mid();
        await light(g, prop, c.x + Math.cos(t) * 9 * me.s, c.y + Math.sin(t) * 3.2 * me.s, 110);
      }
      // They circle it, faster and faster, and it fades away among them.
      p.eyes = 'closed';
      let a = 0;
      await animate(900, g, t => {
        a += 0.05 + 0.25 * t;
        ring(prop, mid(), a, 9 - 2.5 * t, me.s);
        me.alpha = t < 0.55 ? 1 : 1 - easeInOut((t - 0.55) / 0.45);
      });
      me.alpha = 0;
      flare(me, mid().x, mid().y, 14, 10);
      // Off they float in a line, bobbing, one behind the other.
      const there = spotPoint(me, spot) || end, s1 = spotScale(me, spot);
      const from = mid(), to = { x: there.x, y: there.y - 6 * s1 };
      const dist = Math.hypot(to.x - from.x, to.y - from.y), ms = clamp(dist / (110 * me.s) * 1000, 700, 1900);
      const rise = Math.min(36 * me.s, dist * 0.3), starts = prop.flames.map(f => ({ x: f.x, y: f.y }));
      await animate(ms + (N - 1) * GAP, g, t => {
        const at = t * (ms + (N - 1) * GAP);
        prop.flames.forEach((f, i) => {
          const k = clamp((at - i * GAP) / ms, 0, 1), e = easeInOut(k);
          const sx = lerp(starts[i].x, from.x, Math.min(1, k * 4)), sy = lerp(starts[i].y, from.y, Math.min(1, k * 4));
          f.x = lerp(sx, to.x, e); f.y = lerp(sy, to.y, e) - Math.sin(Math.PI * k) * rise + Math.sin(at / 150 + i) * 1.2 * me.s;
        });
      });
      // There: they circle again, and it's back in their middle.
      Object.assign(me, { x: there.x, y: there.y, s: s1 });
      a = 0;
      await animate(700, g, t => {
        a += 0.28 - 0.2 * t;
        ring(prop, mid(), a, 6.5 + 2.5 * t, me.s);
        me.alpha = t < 0.35 ? 0 : easeInOut((t - 0.35) / 0.65);
      });
      me.alpha = 1;
      p.eyes = 'center';
      pulse(me, 'stretch');
      // They go out one by one.
      for (const f of [...prop.flames]) await douse(g, prop, f, 130);
    } finally {
      props.delete(prop);
      me.alpha = 1;
      p.eyes = 'center';
    }
    await wait(160, g);
  },
};
