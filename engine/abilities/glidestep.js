// Gliding along without a step (Dracula): his cloak comes down to the ground, and he goes over it as evenly as if he
// stood still and the ground went by. Only the hem trails behind him once he's under way, and settles when he stops.

import { clockNow } from '../clock.js';
import { tick, wait, clamp } from '../core.js';
import { setShape } from '../companion.js';

const SPEED = 12;                // his pixels a second
const SOFT = 340;                // ms until he's at full speed

export default {
  label: 'Glides without a step',
  async walk(ledge, toX, g, { stayTurned = false } = {}) {
    const me = g.me, p = me.pose;
    let geo = ledge.geom();
    if (!geo) return false;
    let dx = me.x - geo.x1;
    const goal = toX - geo.x1, dir = Math.sign(goal - dx);
    if (!dir) return true;
    const speed = SPEED * me.s * (me.hurry ? 2 : 1) * (me.design.moves?.pace ?? 1);
    setShape(me, 'side', 'side', dir);
    await wait(180, g);
    let last = clockNow(), under = 0;
    try {
      while (Math.abs(goal - dx) > 0.5) {
        await tick(g);
        const now = clockNow(), dt = Math.min(0.1, (now - last) / 1000), left = Math.abs(goal - dx);
        last = now;
        under += dt * 1000;
        // Softly off, and softly to a stop.
        const v = speed * clamp(Math.min(0.25 + under / SOFT, 0.25 + left / (3 * me.s)), 0, 1);
        dx += dir * Math.min(left, v * dt);
        geo = ledge.geom();
        if (!geo) return false;
        me.x = geo.x1 + dx; me.y = geo.y;
        p.variant = v > 0.7 * speed && now % 640 < 400 ? 'trail' : null;
      }
    } finally {
      p.variant = null;
    }
    if (!stayTurned) { setShape(me, 'normal', 'front'); await wait(160, g); }
    return true;
  },
};
