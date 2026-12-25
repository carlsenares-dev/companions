// How a pigeon walks (Coo): busily, her head jerking back and forth as if it were tied to her feet.
// It darts ahead, stays where it is while she walks after it, stays a little longer than looks
// comfortable, and darts ahead again. In a hurry it's all a blur.
//
// Her design draws the places her head can have over her body as looks of her side view: "lead" (a pixel
// ahead), her plain side view, "trail" and "trail2" (one and two behind). She moves whole pixels, so her
// head really does stand still in between.

import { clockNow } from '../clock.js';
import { tick, wait } from '../core.js';
import { setShape } from '../companion.js';

const LOOKS = ['lead', null, 'trail', 'trail2'];
const SPEED = 13;                           // her pixels per second

export default {
  label: 'Walks with a jerking head',
  async walk(ledge, toX, g, { stayTurned = false } = {}) {
    const me = g.me, p = me.pose;
    let geo = ledge.geom();
    if (!geo) return false;
    const from = me.x - geo.x1, goal = toX - geo.x1, dir = Math.sign(goal - from), far = Math.abs(goal - from);
    if (far < 0.5) return true;
    p.eyes = 'center';
    setShape(me, 'side', 'side', dir);
    await wait(180, g);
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
        p.stride = n * Math.PI / LOOKS.length;    // a step each time her head darts ahead
        p.variant = LOOKS[n % LOOKS.length];
      }
    } finally { Object.assign(p, { variant: null, legs: 'stand', stride: 0, eyes: 'center' }); }
    if (!stayTurned) { setShape(me, 'normal', 'front'); await wait(160, g); }
    return true;
  },
};
