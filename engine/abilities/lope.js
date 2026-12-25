// Loping along, like an otter on land: side-on, in quick little bounds, its whole body rising and
// settling with every one (the engine's side-on walk, its legs swinging, with a bounce). A long
// way along one surface it doesn't bother: it flops onto its belly and slides there (slide.js), if
// it slides at all. A design walks this way with "walk": "lope" in its moves.

import { tick } from '../core.js';
import { walkOn } from '../travel.js';
import { can, possible } from '../catalog.js';
import { slideAlong } from './slide.js';

const SLIDE_FROM = 36;           // a walk at least this long (its pixels) is a slide instead

export default {
  label: 'Lopes along',
  async walk(ledge, toX, g, opts) {
    const me = g.me;
    if (Math.abs(toX - me.x) < 0.5) return !!ledge.geom();      // already there
    if (Math.abs(toX - me.x) >= SLIDE_FROM * me.s && possible(me.design, 'slide') && can(me, 'slide')) return slideAlong(g, ledge, toX, opts);
    let done = false;
    const walk = walkOn(ledge, toX, g, { ...opts, style: 'profile' }).finally(() => { done = true; });
    walk.catch(() => {});
    try {
      while (!done) {
        await tick(g);
        if (!done) me.bob = -Math.round(Math.abs(Math.sin((me.pose.stride || 0) * 0.5)) * me.s);   // a bound to every two steps
      }
    } finally { me.bob = 0; }
    return walk;
  },
};
