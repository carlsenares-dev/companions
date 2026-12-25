// Gloop (a slime): it gathers itself, leaps on the pest with its mouth wide open and lands right over it.
// Round and round the pest goes in its tummy, smaller and smaller, and up comes a burp in its colors.

import { clockNow } from '../clock.js';
import { wait, animate, lerp, clamp, isCurrent, easeOut } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { standHere, miteTo } from '../acts.js';
import { baseOf } from '../travel.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';
import { drops, findOf, show, tummy, mouth } from './goo.js';

// Bits of the pest going round in its tummy, fewer and fewer.
function swirl(me, colors) {
  const it = { kind: 'gloop', owner: me, left: 1, t0: clockNow(), drawFront(now) {
    const q = tummy(me), s = me.s, n = Math.ceil(9 * it.left);
    const px = Array.from({ length: n }, (_, i) => {
      const a = (now - it.t0) / 130 + i * 2.4, r = (i % 3 + 0.6) * (0.4 + 0.6 * it.left);
      return [Math.round(Math.cos(a) * r * 1.3), Math.round(Math.sin(a) * r * 0.8), colors[i % colors.length]];
    });
    blit(px, q.x - s / 2, q.y - s / 2, s, now, null);
  } };
  props.add(it);
  return it;
}

export default {
  label: 'Gloops it up',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1, find = findOf(me);
    standHere(me);
    const base = me.anchor && baseOf(me.anchor), geo = base?.geom();
    let inside = null;
    try {
      setShape(me, 'side', 'side', dir);
      await miteTo(g, mite, me.x + dir * 18 * s, 600);
      // It gathers itself...
      pulse(me, 'sideSquash');
      await wait(120, g);
      p.variant = 'gulp';
      // ...and gloop.
      const x0 = me.x, x1 = geo ? clamp(mite.x, geo.x1 + 6 * s, geo.x2 - 6 * s) : x0;
      me.moving = true;
      try {
        await animate(360, g, t => { me.x = lerp(x0, x1, t); me.jump = 4 * 7 * s * t * (1 - t); });
      } finally { if (isCurrent(g)) { me.moving = false; me.jump = 0; } }
      if (geo && me.anchor) me.anchor = { ...me.anchor, dx: me.x - geo.x1 };
      const from = { x: mite.x, y: mite.y }, s0 = mite.s;
      mite.hit = 1;
      mite.alive = false;
      props.delete(mite);
      drops(me, me.x, me.y - s, 9, { spread: 12 });
      show(me, 'none');
      inside = swirl(me, mite.colors);
      p.variant = null; p.eyes = 'closed';
      pulse(me, 'sideSquash');
      await wait(240, g);
      for (let k = 0; k < 3; k++) { pulse(me, k % 2 ? 'sideSquash' : 'stretch'); await animate(230, g, t => { inside.left = 1 - (k + t) / 3.4; }); }
      props.delete(inside); inside = null;
      // Up it comes.
      p.variant = 'gulp'; p.eyes = 'wide';
      const top = mouth(me);
      fx.burst(top.x + dir * 2 * s, top.y - s, s, mite.colors.slice(0, 3), 8, 5, -12, 520);
      if (mite.foe) {                                   // in a duel (fights.js) the other comes back out, in an arc, beside it
        const on = dir * 14 * s, room = x => !geo || (x > geo.x1 + 6 * s && x < geo.x2 - 6 * s);
        const x2 = room(me.x + on) || !room(me.x - on) ? me.x + on : me.x - on;
        mite.alpha = 1;
        await animate(450, g, t => {
          mite.x = lerp(top.x, x2, easeOut(t)); mite.y = lerp(top.y, from.y, t) - 4 * 6 * s * t * (1 - t);
          mite.s = Math.max(1, Math.round(lerp(s0 * 0.4, s0, t)));
        });
      }
      await wait(300, g);
      show(me, find);
      p.variant = 'happy';
      await wait(350, g);
    } finally {
      if (inside) props.delete(inside);
      show(me, find);
      if (isCurrent(g)) { p.variant = null; p.eyes = 'center'; }
    }
  },
};
