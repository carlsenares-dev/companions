// Why the kappa would do anything for a cucumber. One comes out of his shell. He looks at it for a while, and
// eats it from one end to the other, quick as a typewriter, all but two slices. Those go on his eyes, and he
// has never been so happy. Then he can't stand it any longer, and eats them as well.

import { wait, animate, lerp } from '../core.js';
import { pulse, setShape } from '../companion.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';
import { onFours } from './bluedye.js';
import { cucumberPx, crumbs, slicesProp, CUKE_LONG } from './kappadish.js';

const LEFT = 3;                  // the columns left of it for the slices

// The slices from his eyes go in, one after the other (his sleep ends with it, too: dishsoak.js).
export async function eatSlices(g, slices) {
  const me = g.me, p = me.pose, s = me.s;
  for (const i of [0, 1]) {
    p.eyes = i ? 'center' : 'closed';
    await animate(240, g, t => { slices.off[i] = { c: (i ? -3.5 : 3.5) * t, r: 5 * t }; });
    slices.off[i] = null;
    p.variant = 'open'; pulse(me, 'squash');
    crumbs(me, me.x, me.y - me.jump - (me.shape.bh + me.shape.leg - 11) * s, 5);
    await wait(150, g);
    p.variant = null;
    await wait(170, g);
  }
}

export default {
  label: 'Eats a cucumber, all but two slices',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s;
    standHere(me);
    if (!me.anchor) return;
    let cuke = null, slices = null;
    const y = () => me.y - me.jump + me.bob - 6 * s;
    try {
      onFours(me);
      p.eyes = 'right'; p.armR = 'up';
      await wait(300, g);
      cuke = { kind: 'cucumber', owner: me, x: me.x + 12 * s, up: 14, from: 0, drawFront(now) { blit(cucumberPx(cuke.from), cuke.x, y() - cuke.up * s, s, now, null); } };
      props.add(cuke);
      fx.star(cuke.x, y() - 18 * s, 460);
      await wait(420, g);
      p.armsFront = true;
      await animate(300, g, t => { cuke.x = lerp(me.x + 12 * s, me.x, t); cuke.up = 14 * (1 - t); if (t > 0.5) p.armR = p.armL = 'side'; });
      cuke.x = me.x; cuke.up = 0;
      // Look at it.
      p.eyes = 'down'; await wait(600, g);
      p.variant = 'smile'; p.eyes = 'closed'; fx.heart(me.x + 6 * s, me.y - 20 * s, s);
      await wait(700, g);
      // From one end to the other.
      const n = CUKE_LONG - LEFT;
      for (let k = 1; k <= n; k++) {
        p.eyes = k < n * 0.35 ? 'left' : k < n * 0.7 ? 'down' : 'right';
        p.variant = k % 2 ? 'open' : null;
        cuke.from = k;
        cuke.x = me.x + s * (n / 2 - k) * 0.35;                       // (it comes toward his beak as it gets shorter)
        crumbs(me, cuke.x + (k - (CUKE_LONG >> 1)) * s, y() - 2 * s, 2);
        await wait(95, g);
      }
      p.variant = null; p.eyes = 'down';
      await wait(500, g);
      // Two slices left. Hm! On his eyes with them.
      p.eyes = 'up'; await wait(450, g);
      p.eyes = 'closed';
      const x0 = cuke.x + (CUKE_LONG / 2 - LEFT / 2) * s;
      props.delete(cuke); cuke = null;
      slices = slicesProp(me);
      await animate(420, g, t => { slices.off.forEach((q, i) => { const k = 1 - t; q.c = k * ((x0 - me.x) / s - (i ? 3.5 : -3.5)); q.r = 5 * k - 4 * 5 * t * (1 - t); }); });
      slices.off.forEach(q => { q.c = 0; q.r = 0; });
      p.variant = 'smile';
      me.rotAround = 'feet';
      await animate(2600, g, t => { me.rot = 0.05 * Math.sin(t * Math.PI * 4); });
      me.rot = 0;
      // Hm.
      p.variant = null; await wait(700, g);
      await eatSlices(g, slices);
      props.delete(slices); slices = null;
      p.eyes = 'center'; p.variant = 'smile';
      await wait(600, g);
    } finally {
      if (cuke) props.delete(cuke);
      if (slices) props.delete(slices);
      me.rot = 0;
      Object.assign(p, { armL: 'side', armR: 'side', armsFront: false, eyes: 'center', variant: null });
      setShape(me, 'normal', 'front');
    }
    await wait(150, g);
  },
};
