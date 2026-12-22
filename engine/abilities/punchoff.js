// Far trips by punch (Kapow): it turns its back on where it wants to be, more or less, punches the ground, and that
// does it. Off it shoots in a flash, a string of bubbles in every color behind it, its eyes looking at the view on both
// sides. Down below it punches again, so as to stop, which works just as well.
//
// strike() and flash() are in flashpunch.js.

import { clockNow } from '../clock.js';
import { wait, animate, lerp, clamp, rand, easeOut } from '../core.js';
import { setShape, spotPoint, spotScale } from '../companion.js';
import { ceiling } from '../world.js';
import * as fx from '../particles.js';
import { arcHeight } from './bounce.js';
import { turnTo } from './jump.js';
import { RAINBOW, flash } from './flashpunch.js';

const DUST = ['#E9E2D8', '#D8CFC2'];
const RING = [[1, 0], [2, 0], [0, 1], [3, 1], [0, 2], [3, 2], [1, 3], [2, 3]], DOT = [[0, -1], [-1, 0], [1, 0], [0, 1]];

export default {
  label: 'Punches the ground and is off',
  async travel(spot, g) {
    const me = g.me, p = me.pose, s0 = me.s, x0 = me.x, y0 = me.y, s1 = spotScale(me, spot);
    let end = spotPoint(me, spot);
    if (!end) return;
    const dir = Math.sign(end.x - x0) || me.face || 1, dist = Math.hypot(end.x - x0, end.y - y0);
    try {
      turnTo(me, dir);
      p.variant = 'cock';
      // Nose up, club down.
      await animate(420, g, t => { me.rot = -dir * 0.3 * easeOut(t); me.jump = 3 * me.s * easeOut(t); });
      await wait(170, g);
      p.variant = 'armless';
      flash(me, x0 - dir * 2 * s0, y0 - 2 * s0);
      fx.burst(x0, y0, s0, DUST, 12, 12, 30, 460);
      const over = Math.min(arcHeight(end.y - y0, clamp(dist * 0.2, 9 * s0, 34 * s0)), Math.max(3 * s0, (y0 + end.y) / 2 - (ceiling() ?? 0) - 24 * s0));
      let was = { x: x0, y: y0 }, last = 0, n = 0;
      me.rotAround = 'center';
      p.legs = 'none';
      await animate(clamp(dist / (78 * s0), 0.6, 2.4) * (me.hurry ? 700 : 1000), g, t => {
        end = spotPoint(me, spot) || end;
        // Off like a shot, slower and slower towards the end.
        const k = lerp(t, 1 - (1 - t) * (1 - t), 0.55);
        me.x = lerp(x0, end.x, k); me.y = lerp(y0, end.y, k);
        me.jump = 4 * over * k * (1 - k);
        me.s = Math.round(lerp(s0, s1, clamp((k - 0.35) / 0.3, 0, 1)));
        if (t > 0.12) p.variant = null;
        const y = me.y - me.jump, slope = Math.atan2(y - was.y, Math.abs(me.x - was.x) || 1e-6);
        if (t > 0.01) me.rot = dir * clamp(slope, -0.8, 0.6) * Math.min(1, (1 - t) * 5);
        was = { x: me.x, y };
        const now = clockNow();
        if (now - last > 26 && t < 0.92) {
          last = now;
          const c = RAINBOW[n++ % 7], big = n % 3 === 0;
          fx.emit({ kind: 'sprite', art: (big ? RING : DOT).map(([a, b]) => [a, b, c]), x: me.x - dir * rand(7, 11) * me.s, y: y - rand(3, 11) * me.s, vx: -dir * rand(0, 4) * me.s, vy: -rand(1, 4) * me.s, life: rand(700, 1300), scale: Math.max(1, Math.round(me.s * (big ? 0.6 : 0.8))), wobble: true });
        }
      });
      // And stop.
      Object.assign(me, { x: end.x, y: end.y, jump: 0, rot: 0, rotAround: 'feet' });
      p.legs = 'stand';
      p.variant = 'armless';
      flash(me, me.x + dir * 5 * me.s, me.y - me.s, 0.65);
      fx.burst(me.x, me.y, me.s, DUST, 8, 8, 20, 380);
      await animate(260, g, t => { me.jump = 4 * me.s * 4 * t * (1 - t); if (t > 0.35) p.variant = null; });
    } finally { Object.assign(p, { variant: null, legs: 'stand' }); Object.assign(me, { rot: 0, rotAround: 'feet', jump: 0 }); }
    await wait(200, g);
    setShape(me, 'normal', 'front');
    await wait(180, g);
  },
};
