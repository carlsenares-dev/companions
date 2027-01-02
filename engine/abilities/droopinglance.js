// How Don Quixote walks: upright and with long steps, the lance ahead. It is far too long for him, so with every step its tip sinks a
// little. When it bumps on the ground he stops, heaves it up again, and goes on as if that had been a greeting. Running (me.hurry)
// he charges, and it stays level.
import { clockNow } from '../clock.js';
import { animate, clamp, easeInOut, easeOut, lerp, tick, wait } from '../core.js';
import { setShape } from '../companion.js';
import * as fx from '../particles.js';
import { DOWN, LEVEL, LONG, couch, shoulder } from './quixoteparts.js';

const STEP = 4.6, UP = LEVEL - 0.62, ARM = 0.5;        // a step, its pixels; how the lance is carried; how far his arm is out
const STEPS = 7;                                       // from up there to the ground

export default {
  label: 'Lance ahead',
  async walk(ledge, toX, g, { stayTurned } = {}) {
    const me = g.me, p = me.pose, from = ledge.geom(), face = Math.sign(toX - me.x);
    if (!from) return false;
    if (!face) return true;
    const mine = p.armR === 'side' && !p.hold && !p.grip, goal = toX - from.x1;
    const carry = (a, out = ARM) => { if (mine) couch(me, a, out); };
    let dx = me.x - from.x1;
    setShape(me, 'side', 'side', face);
    p.eyes = face > 0 ? 'right' : 'left';
    try {
      // Down it comes, out of the upright.
      await animate(200, g, t => carry(lerp(0.25, UP, easeInOut(t)), ARM * t));
      p.legs = 'walk'; p.stride = 0;
      for (;;) {
        const left = Math.abs(goal - dx), steps = Math.max(1, Math.round(left / (STEP * me.s))), now = me.hurry ? steps : Math.min(steps, steps < STEPS + 3 ? steps : STEPS);
        const a0 = dx, far = now === steps ? left : left * now / steps, start = clockNow(), ms = now * (me.hurry ? 150 : 290) * (g.tempo ?? 1);
        for (let t = 0; t < 1;) {
          await tick(g);
          const q = ledge.geom();
          if (!q) return false;
          t = Math.min(1, (clockNow() - start) / ms);
          const u = t * now;
          dx = a0 + face * far * t;
          me.x = q.x1 + dx; me.y = q.y;
          p.stride = Math.PI * u;
          me.bob = -Math.round(0.9 * Math.abs(Math.sin(Math.PI * u)) * me.s);
          // (It sinks at each step, as the foot comes down, and quivers.)
          const sunk = Math.min(1, (Math.floor(u) + easeOut(clamp((u % 1) * 2, 0, 1))) / STEPS);
          carry(me.hurry ? LEVEL - 0.06 + 0.05 * Math.sin(2 * Math.PI * u) : lerp(UP, DOWN, sunk * sunk) + 0.03 * Math.sin(2 * Math.PI * u));
        }
        me.bob = 0;
        if (now === steps) break;
        // Bump. He heaves it up again, leaning back.
        p.stride = 0; p.legs = 'stand'; p.eyes = 'down';
        carry(DOWN);
        fx.burst(me.x + face * (LONG + 3) * me.s, me.y, me.s, ['#D8CFC2', '#EDE7DF'], 4, 4, 10, 260);
        await animate(180, g, t => carry(DOWN - 0.09 * Math.sin(Math.PI * t)));
        await wait(160, g);
        await animate(420, g, t => { const k = easeInOut(t); carry(lerp(DOWN, UP, k)); me.rot = -face * 0.12 * Math.sin(Math.PI * k); });
        me.rot = 0;
        p.eyes = face > 0 ? 'right' : 'left'; p.legs = 'walk';
      }
      p.legs = 'stand'; p.stride = 0;
      if (!stayTurned) {
        const a = mine ? LEVEL : 0;
        await animate(170, g, t => carry(lerp(a, 0.3, easeInOut(t)), ARM * (1 - t)));
        if (mine) shoulder(me);
        p.eyes = 'center';
        setShape(me, 'normal', 'front');
        await wait(160, g);
      }
      return true;
    } finally {
      Object.assign(p, { stride: 0, legs: 'stand', eyes: 'center' });
      if (mine) shoulder(me);
      me.bob = 0; me.rot = 0;
    }
  },
};
