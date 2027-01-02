// His boots are a little too large, and a beat ahead of him. One goes forward by itself, sets down and waits; then he comes after it,
// leaning back at first and hurrying at the end. By then the other one has gone on already.

import { clockNow } from '../clock.js';
import { tick, wait, clamp, lerp, easeInOut, easeOut } from '../core.js';
import { setShape } from '../companion.js';

const STEP = 5;                  // how far he gets with each step (his pixels)
const AHEAD = 3;                 // how far in front of him a boot sets down, and how far behind him it is left
const LEAN = 0.17;               // how far he leans back as it goes (radians)

export default {
  label: 'Boots walk ahead',
  async walk(ledge, toX, g, { stayTurned } = {}) {
    const me = g.me, p = me.pose, from = ledge.geom();
    if (!from) return false;
    const dx = me.x - from.x1, far = toX - me.x, dir = Math.sign(far);
    if (!dir) return true;
    const steps = Math.max(1, Math.round(Math.abs(far) / (STEP * me.s))), long = Math.abs(far) / steps / me.s, leg = me.shapes.side.leg;
    setShape(me, 'side', 'side', dir);
    try {
      await wait(160, g);
      const start = clockNow(), ms = steps * (me.hurry ? 190 : 350) * (g.tempo ?? 1);
      for (;;) {
        await tick(g);
        const q = ledge.geom();
        if (!q) return false;
        const t = Math.min(1, (clockNow() - start) / ms), i = Math.min(steps - 1, Math.floor(t * steps)), u = t * steps - i;
        const boot = easeOut(clamp(u / 0.38, 0, 1)), he = easeInOut(clamp((u - 0.3) / 0.7, 0, 1));
        // Where both boots are, from his middle. (The first sets out from where he stands, and after the last one he stands again.)
        const last = i === steps - 1, back = i ? AHEAD - long : 0, goal = last ? 0 : AHEAD;
        const stepping = lerp(back, long + goal, boot) - long * he, standing = lerp(i ? AHEAD : 0, last ? long : AHEAD, last ? clamp((u - 0.45) / 0.55, 0, 1) : 0) - long * he;
        const lean = -LEAN * Math.sin(Math.PI * clamp(u / 0.8, 0, 1)) + 0.05 * Math.sin(Math.PI * clamp((u - 0.55) / 0.45, 0, 1));
        const turn = off => -Math.asin(clamp(off / leg, -0.85, 0.85)) - lean;
        p.legTurns = i % 2 ? [turn(standing), turn(stepping)] : [turn(stepping), turn(standing)];
        me.rot = dir * lean;
        p.tail = -0.22 * Math.sin(Math.PI * u);
        me.bob = -Math.round(0.5 * Math.sin(Math.PI * clamp((u - 0.3) / 0.7, 0, 1)) * me.s);
        me.x = q.x1 + dx + dir * (i + he) * long * me.s;
        me.y = q.y;
        if (t === 1) break;
      }
      me.x = ledge.geom().x1 + dx + far;
    } finally {
      Object.assign(p, { legTurns: null, tail: 0 });
      Object.assign(me, { rot: 0, bob: 0 });
    }
    if (!stayTurned) { await wait(90, g); setShape(me, 'normal', 'front'); await wait(140, g); }
    return true;
  },
};
