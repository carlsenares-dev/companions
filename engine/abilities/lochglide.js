// Gliding along in her own water (Nessie): her little loch goes where she goes, a bow wave in front
// of her neck, and behind her the humps rise and fall one after the other.

import { tick, clamp } from '../core.js';
import { clockNow } from '../clock.js';
import { setShape } from '../companion.js';
import { apart, together, turnTo, trickle } from './lochparts.js';

const SPEED = 12;                // her pixels a second
const WAVE = 300;                // ms for a rise and fall of her humps, in radians

export default {
  label: 'Glides along in water',
  async walk(ledge, toX, g, { stayTurned = false } = {}) {
    const me = g.me, p = me.pose, s = me.s;
    let q = ledge.geom();
    if (!q) return false;
    let dx = me.x - q.x1;
    const goal = toX - q.x1, dir = Math.sign(goal - dx);
    if (Math.abs(goal - dx) < 0.5) return true;
    await turnTo(g, dir);
    const loch = apart(me, { pace: 2 }), speed = SPEED * s * (me.hurry ? 2 : 1), way = Math.abs(goal - dx);
    try {
      let last = clockNow(), v = 0, next = 0;
      const t0 = last;
      while (Math.abs(goal - dx) > 0.5) {
        await tick(g);
        const now = clockNow(), dt = Math.min(0.1, (now - last) / 1000), left = Math.abs(goal - dx);
        last = now;
        // She gathers way and slows down again, as something heavy in the water does.
        v = Math.min(v + speed * 3 * dt, speed, Math.max(speed * 0.25, left * 4));
        dx += dir * Math.min(left, v * dt);
        q = ledge.geom();
        if (!q) return false;
        me.x = q.x1 + dx; me.y = q.y;
        const swing = clamp((now - t0) / 400, 0, 1) * clamp(left / (4 * s), 0, 1) * Math.min(1, way / (8 * s)), ph = (now - t0) / WAVE;
        loch.things.forEach((t, i) => { t.up = 1 + 0.2 * swing * Math.sin(ph + (loch.things.length - i) * 1.7); });
        me.sink = swing * 0.028 * (1 + Math.sin(ph));
        if (now > next) { next = now + 90 / (me.hurry ? 2 : 1); trickle(me, 6, -dir * 0.4); }
      }
    } finally {
      together(me, loch);
      p.eyes = 'center';
    }
    if (!stayTurned) setShape(me, 'normal', 'front');
    return true;
  },
};
