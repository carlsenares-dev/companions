// Walking like a hen: her head stays exactly where it is while the rest of her walks on underneath
// it, and only when her neck won't stretch any further does it dart ahead, and waits there again.
// She moves a whole pixel at a time, so on the screen her head really stands still in between.
//
// Her design draws the three places her head can have over her body as looks of her side view:
// "lead" (a pixel ahead), her plain side view, and "trail" (a pixel behind).

import { clockNow } from '../clock.js';
import { tick, wait } from '../core.js';
import { setShape } from '../companion.js';

const LOOKS = ['lead', null, 'trail'];      // a step: her head ahead, above, behind, and it darts ahead again
const SPEED = 9;                             // her pixels per second

export default {
  label: 'Struts along, her head held still',
  async walk(ledge, toX, g, { stayTurned = false } = {}) {
    const me = g.me, p = me.pose;
    let geo = ledge.geom();
    if (!geo) return false;
    const from = me.x - geo.x1, goal = toX - geo.x1, dir = Math.sign(goal - from), far = Math.abs(goal - from);
    if (far < 0.5) return true;
    p.eyes = dir < 0 ? 'left' : 'right';
    setShape(me, 'side', 'side', dir);
    await wait(200, g);
    p.legs = 'walk';
    try {
      let gone = 0, last = clockNow();
      while (gone < far) {
        await tick(g);
        const now = clockNow(), dt = Math.min(0.1, (now - last) / 1000);
        last = now;
        geo = ledge.geom();
        if (!geo) return false;
        gone = Math.min(far, gone + SPEED * me.s * dt * (me.hurry ? 2.4 : 1) * (me.design.moves?.pace ?? 1));
        const n = Math.floor(gone / me.s);
        me.x = geo.x1 + (gone >= far ? goal : from + dir * n * me.s);
        me.y = geo.y;
        p.stride = n * Math.PI / 3;              // a step every three pixels: as her head darts ahead
        p.variant = LOOKS[n % LOOKS.length];
      }
    } finally { Object.assign(p, { variant: null, legs: 'stand', stride: 0, eyes: 'center' }); }
    if (!stayTurned) { setShape(me, 'normal', 'front'); await wait(160, g); }
    return true;
  },
};
