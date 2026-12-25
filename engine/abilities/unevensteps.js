// Walking on two legs that weren't made for each other (Frankenstein's Monster): a long step and a short one, a long
// one and a short one. On the long leg he comes up a little, on the short one he goes down again.

import { clockNow } from '../clock.js';
import { tick, wait } from '../core.js';
import { setShape } from '../companion.js';

const SPEED = 9;                 // his pixels a second
const STEPS = 6;                 // his pixels for the two together

export default {
  label: 'Walks on two odd legs',
  async walk(ledge, toX, g, { stayTurned = false } = {}) {
    const me = g.me, p = me.pose;
    let geo = ledge.geom();
    if (!geo) return false;
    let dx = me.x - geo.x1, last = clockNow(), gone = 0;
    const goal = toX - geo.x1, dir = Math.sign(goal - dx);
    if (!dir) return true;
    const speed = SPEED * me.s * (me.hurry ? 2 : 1) * (me.design.moves?.pace ?? 1);
    setShape(me, 'side', 'side', dir);
    await wait(200, g);
    p.legs = 'walk'; p.stride = 0;
    last = clockNow();
    try {
      while (Math.abs(goal - dx) > 0.5) {
        await tick(g);
        const now = clockNow(), dt = Math.min(0.1, (now - last) / 1000), at = (gone / STEPS) % 1, high = at < 0.62;
        last = now;
        // (Slower up on the long one, and down quickly on the other.)
        const step = Math.min(Math.abs(goal - dx), speed * (high ? 0.85 : 1.3) * dt);
        dx += dir * step; gone += step / me.s;
        geo = ledge.geom();
        if (!geo) return false;
        me.x = geo.x1 + dx; me.y = geo.y;
        p.stride = (Math.floor(gone / STEPS) + (high ? at / 1.24 : 0.5 + (at - 0.62) / 0.76)) * 3.2;
        me.jump = high ? Math.round(1.4 * Math.sin((Math.PI * at) / 0.62)) * me.s : 0;
        me.rot = dir * (high ? 0.05 : -0.03);
      }
    } finally {
      me.jump = 0; me.rot = 0;
      p.legs = 'stand'; p.stride = 0;
    }
    if (!stayTurned) { setShape(me, 'normal', 'front'); await wait(160, g); }
    return true;
  },
};
